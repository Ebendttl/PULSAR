// End-to-end check of the full PULSAR pipeline against a live network:
// Walrus upload -> create drop -> Seal encrypt -> publish -> mint ->
// decrypt as holder -> decrypt denied for a stranger.
//
//   node scripts/e2e.ts

import { SuiGraphQLClient } from "@mysten/sui/graphql";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import type { Transaction } from "@mysten/sui/transactions";
import { NETWORK, RPC } from "../src/lib/config.ts";
import { listDrops, listMints, listPasses, createdIds, getDrop } from "../src/lib/queries.ts";
import { createSealClient, createSessionKey, decryptDrop, encryptForDrop } from "../src/lib/seal.ts";
import { createDropTx, mintTx, publishDropTx } from "../src/lib/transactions.ts";
import { readBlob, storeBlob } from "../src/lib/walrus.ts";
import { loadSigner } from "./signer.ts";

const client = new SuiGrpcClient({ network: NETWORK, baseUrl: RPC.grpc });
const events = new SuiGraphQLClient({ network: NETWORK, url: RPC.graphql });
const signer = loadSigner();
const me = signer.toSuiAddress();
const seal = createSealClient(client);

const step = (label: string) => console.log(`\n▸ ${label}`);
const ok = (label: string) => console.log(`  ✓ ${label}`);

async function run(tx: Transaction) {
  tx.setSenderIfNotSet(me);
  const result = await client.signAndExecuteTransaction({
    transaction: tx,
    signer,
    include: { effects: true, objectTypes: true },
  });
  if (!result.Transaction) throw new Error(JSON.stringify(result.FailedTransaction?.status));
  await client.waitForTransaction({ digest: result.Transaction.digest });
  return result.Transaction;
}

step("Upload cover to Walrus");
const cover = await storeBlob(new TextEncoder().encode(`pulsar-e2e-cover-${Date.now()}`), {
  owner: me,
  epochs: 2,
  onAttempt: (p) => console.log(`  … ${new URL(p).host}`),
});
ok(`cover ${cover.blobId}`);

step("Create drop");
const price = 10_000_000n; // 0.01 SUI
const created = await run(
  createDropTx(
    {
      title: "[e2e] Signal",
      artist: "PULSAR CI",
      description: "Automated end-to-end check",
      category: 5,
      coverBlobId: cover.blobId,
      price,
      supply: 5,
      perWalletLimit: 2,
      startsAt: 0,
      endsAt: 0,
      royaltyBps: 500,
    },
    me,
  ),
);
const { dropId, capId } = createdIds(created.effects!.changedObjects, created.objectTypes ?? {});
if (!dropId || !capId) throw new Error("create_drop did not create Drop + CreatorCap");
ok(`drop ${dropId}`);

step("Seal-encrypt content and store ciphertext");
const secret = new TextEncoder().encode(`the secret track ${crypto.randomUUID()}`);
const ciphertext = await encryptForDrop(seal, dropId, secret);
const content = await storeBlob(ciphertext, { owner: me, epochs: 2 });
ok(`${ciphertext.length} bytes encrypted -> ${content.blobId}`);

step("Publish");
await run(publishDropTx({ capId, dropId, contentBlobId: content.blobId, contentType: "text/plain", contentSize: secret.length }));
const live = await getDrop(client, dropId);
if (!live?.isLive) throw new Error("drop not live after publish");
ok("drop is live");

step("Mint a pass");
const mint = await run(mintTx({ dropId, price, sender: me }));
ok(`digest ${mint.digest}`);
const pass = (await listPasses(client, me)).find((p) => p.dropId === dropId);
if (!pass) throw new Error("pass not found in owner's objects");
ok(`pass #${pass.edition} ${pass.id}`);

step("Decrypt as holder");
const sessionKey = await createSessionKey(client, me, async (msg) => (await signer.signPersonalMessage(msg)).signature);
const fetched = await readBlob(content.blobId);
const plaintext = await decryptDrop({ seal, suiClient: client, sessionKey, dropId, proof: { kind: "pass", passId: pass.id }, ciphertext: fetched });
if (new TextDecoder().decode(plaintext) !== new TextDecoder().decode(secret)) throw new Error("plaintext mismatch");
ok(`decrypted: "${new TextDecoder().decode(plaintext)}"`);

step("Decrypt as a stranger (must fail)");
// Fresh client: SealClient caches derived keys, and the stranger must not
// benefit from the holder's cache.
const strangerSeal = createSealClient(client);
const stranger = new Ed25519Keypair();
const strangerKey = await createSessionKey(client, stranger.toSuiAddress(), async (msg) => (await stranger.signPersonalMessage(msg)).signature);
try {
  await decryptDrop({ seal: strangerSeal, suiClient: client, sessionKey: strangerKey, dropId, proof: { kind: "pass", passId: pass.id }, ciphertext: fetched });
  throw new Error("SECURITY: stranger decrypted content");
} catch (error) {
  if (error instanceof Error && error.message.startsWith("SECURITY")) throw error;
  ok(`denied (${(error as Error).constructor.name})`);
}

step("Indexing");
const drops = await listDrops(events, client, 20);
ok(`listDrops sees drop: ${drops.some((d) => d.id === dropId)}`);
const mints = await listMints(events, 20);
ok(`listMints sees mint: ${mints.some((m) => m.passId === pass.id)}`);

console.log("\nAll checks passed.");
