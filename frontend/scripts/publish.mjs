#!/usr/bin/env node
// Publishes the Move package over gRPC and records the created object IDs.
//
//   node scripts/publish.mjs [testnet|mainnet]
//
// Signs with SUI_PRIVATE_KEY (suiprivkey...) if set, otherwise with the
// active address from the local Sui CLI keystore.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { decodeSuiPrivateKey } from "@mysten/sui/cryptography";
import { Transaction } from "@mysten/sui/transactions";
import { fromBase64 } from "@mysten/sui/utils";

const network = process.argv[2] ?? "testnet";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const moveDir = join(root, "move");

function loadSigner() {
  if (process.env.SUI_PRIVATE_KEY) {
    const { secretKey } = decodeSuiPrivateKey(process.env.SUI_PRIVATE_KEY);
    return Ed25519Keypair.fromSecretKey(secretKey);
  }
  const config = join(homedir(), ".sui/sui_config");
  const active = readFileSync(join(config, "client.yaml"), "utf8").match(/active_address:\s*"?(0x[0-9a-f]+)/)?.[1];
  const keys = JSON.parse(readFileSync(join(config, "sui.keystore"), "utf8"));
  for (const entry of keys) {
    const bytes = fromBase64(entry);
    if (bytes[0] !== 0) continue; // ed25519 only
    const kp = Ed25519Keypair.fromSecretKey(bytes.slice(1));
    if (kp.toSuiAddress() === active) return kp;
  }
  throw new Error(`No ed25519 key for active address ${active}`);
}

const { modules, dependencies } = JSON.parse(
  execFileSync("sui", ["move", "build", "--dump-bytecode-as-base64", "--ignore-chain"], {
    cwd: moveDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  })
    .trim()
    .split("\n")
    .pop(),
);

const signer = loadSigner();
const sender = signer.toSuiAddress();
const client = new SuiGrpcClient({ network, baseUrl: `https://fullnode.${network}.sui.io:443` });

const tx = new Transaction();
tx.setSender(sender);
const upgradeCap = tx.publish({ modules, dependencies });
tx.transferObjects([upgradeCap], sender);

console.log(`Publishing ${modules.length} modules to ${network} as ${sender}...`);
const result = await client.signAndExecuteTransaction({
  transaction: tx,
  signer,
  include: { effects: true, objectTypes: true },
});
const txn = result.Transaction ?? result.FailedTransaction;
if (!result.Transaction) throw new Error(`Publish failed: ${JSON.stringify(txn?.status)}`);
await client.waitForTransaction({ digest: txn.digest });

const types = txn.objectTypes ?? {};
const created = txn.effects.changedObjects.filter((o) => o.idOperation === "Created");
const find = (suffix) => created.find((o) => types[o.objectId]?.endsWith(suffix))?.objectId;
const packageId = created.find((o) => types[o.objectId] === "package")?.objectId
  ?? created.find((o) => !types[o.objectId])?.objectId;

// Display V1 is retired on chain; register a Display V2 for `Pass` instead.
const publisherId = find("::package::Publisher");
const passType = `${packageId}::drop::Pass`;
const display = new Transaction();
display.setSender(sender);
const [displayObj, displayCap] = display.moveCall({
  target: "0x2::display_registry::new_with_publisher",
  typeArguments: [passType],
  arguments: [display.object("0xd"), display.object(publisherId)],
});
const fields = {
  name: "{title} · Pass #{edition}",
  description: 'Collector pass for "{title}" by {artist}. Unlocks Seal-encrypted content on PULSAR.',
  image_url: "https://aggregator.walrus-testnet.walrus.space/v1/blobs/{cover_blob_id}",
  creator: "{artist}",
  project_url: "https://github.com/Ebendttl/PULSAR",
};
for (const [key, value] of Object.entries(fields)) {
  display.moveCall({
    target: "0x2::display_registry::set",
    typeArguments: [passType],
    arguments: [displayObj, displayCap, display.pure.string(key), display.pure.string(value)],
  });
}
display.moveCall({ target: "0x2::display_registry::share", typeArguments: [passType], arguments: [displayObj] });
display.transferObjects([displayCap], sender);

console.log("Registering Pass display...");
const displayResult = await client.signAndExecuteTransaction({ transaction: display, signer });
if (!displayResult.Transaction) throw new Error(`Display setup failed: ${JSON.stringify(displayResult.FailedTransaction?.status)}`);
await client.waitForTransaction({ digest: displayResult.Transaction.digest });

const deployment = {
  network,
  packageId,
  protocolId: find("::protocol::Protocol"),
  adminCapId: find("::protocol::AdminCap"),
  transferPolicyId: created.find((o) => types[o.objectId]?.includes("::transfer_policy::TransferPolicy<"))?.objectId,
  upgradeCapId: find("::package::UpgradeCap"),
  publisherId,
  digest: txn.digest,
  publishedAt: new Date().toISOString(),
  publisher: sender,
};

const outDir = join(root, "deployments");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, `${network}.json`), JSON.stringify(deployment, null, 2) + "\n");
console.log(deployment);
