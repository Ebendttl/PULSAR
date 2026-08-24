#!/usr/bin/env node
// Publishes the Move package over gRPC and records the created object IDs.
//
//   node scripts/publish.ts [testnet|mainnet]
//
// Signs with SUI_PRIVATE_KEY (suiprivkey...) if set, otherwise with the
// active address from the local Sui CLI keystore.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Transaction } from "@mysten/sui/transactions";
import { loadSigner } from "./signer.ts";

const network = process.argv[2] ?? "testnet";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const moveDir = join(root, "move");

const { modules, dependencies } = JSON.parse(
  execFileSync("sui", ["move", "build", "--dump-bytecode-as-base64", "--ignore-chain"], {
    cwd: moveDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  })
    .trim()
    .split("\n")
    .pop()!,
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
const find = (suffix: string) => created.find((o) => types[o.objectId]?.endsWith(suffix))?.objectId;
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
  arguments: [display.object("0xd"), display.object(publisherId!)],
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
