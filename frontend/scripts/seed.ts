// Launches PULSAR's demo drops through the same library code the app uses.
// Creates no mints: any activity you see on the site is real.
//
//   python3 scripts/demo_assets.py ./demo-assets
//   node scripts/seed.ts ./demo-assets

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import type { Transaction } from "@mysten/sui/transactions";
import { NETWORK, RPC } from "../src/lib/config.ts";
import { createdIds } from "../src/lib/queries.ts";
import { createSealClient, encryptForDrop } from "../src/lib/seal.ts";
import { createDropTx, publishDropTx, type CreateDropInput } from "../src/lib/transactions.ts";
import { storeBlob } from "../src/lib/walrus.ts";
import { loadSigner } from "./signer.ts";

const dir = process.argv[2] ?? "demo-assets";
const client = new SuiGrpcClient({ network: NETWORK, baseUrl: RPC.grpc });
const signer = loadSigner();
const me = signer.toSuiAddress();
const seal = createSealClient(client);
const SUI = 1_000_000_000n;
const DAY = 86_400_000;
const NOTE = "\n\nDemo drop for the PULSAR testnet showcase. Artist and work are original to this demo.";

interface Seed extends Omit<CreateDropInput, "coverBlobId" | "description"> {
  description: string;
  cover: string;
  content: string;
  contentType: string;
}

const SEEDS: Seed[] = [
  {
    title: "Danfo Dreams",
    artist: "Ìfẹ́ Collective",
    description: "A log-drum lullaby for the 6AM bus. Recorded for everyone who has ever fallen asleep on Ikorodu Road.",
    category: 0,
    price: SUI / 2n,
    supply: 50,
    perWalletLimit: 2,
    startsAt: 0,
    endsAt: 0,
    royaltyBps: 1000,
    cover: "danfo-cover.jpg",
    content: "danfo-track.wav",
    contentType: "audio/wav",
  },
  {
    title: "Third Mainland, 5AM",
    artist: "Ada of Surulere",
    description: "Prose about the ten quiet minutes when Lagos holds its breath. Best read before sunrise.",
    category: 4,
    price: SUI / 10n,
    supply: 200,
    perWalletLimit: 0,
    startsAt: 0,
    endsAt: 0,
    royaltyBps: 500,
    cover: "mainland-cover.jpg",
    content: "mainland-story.txt",
    contentType: "text/plain",
  },
  {
    title: "Adire Frequencies",
    artist: "Studio Indigo Eko",
    description: "Resist-dye geometry rebuilt as signal. The pass unlocks the full 2000×2000 master.",
    category: 2,
    price: 2n * SUI,
    supply: 25,
    perWalletLimit: 1,
    startsAt: 0,
    endsAt: 0,
    royaltyBps: 1500,
    cover: "adire-cover.jpg",
    content: "adire-full.png",
    contentType: "image/png",
  },
  {
    title: "Eko After Dark",
    artist: "Night Bus Films",
    description: "A blackout, a night bus and a DJ who refuses to stop. Pass holders get the treatment now and the short at premiere.",
    category: 1,
    price: SUI,
    supply: 100,
    perWalletLimit: 3,
    startsAt: Date.now() + 5 * DAY,
    endsAt: 0,
    royaltyBps: 1000,
    cover: "eko-cover.jpg",
    content: "eko-treatment.txt",
    contentType: "text/plain",
  },
  {
    title: "Harmattan Wallpapers",
    artist: "Dust & Light",
    description: "Free. Hazy dry-season light for your lock screen, from the season when the Sahara visits Lagos.",
    category: 3,
    price: 0n,
    supply: 1000,
    perWalletLimit: 1,
    startsAt: 0,
    endsAt: 0,
    royaltyBps: 0,
    cover: "harmattan-cover.jpg",
    content: "harmattan-wallpaper.png",
    contentType: "image/png",
  },
];

async function run(tx: Transaction) {
  tx.setSenderIfNotSet(me);
  const result = await client.signAndExecuteTransaction({ transaction: tx, signer, include: { effects: true, objectTypes: true } });
  if (!result.Transaction) throw new Error(JSON.stringify(result.FailedTransaction?.status));
  await client.waitForTransaction({ digest: result.Transaction.digest });
  return result.Transaction;
}

for (const seed of SEEDS) {
  console.log(`\n▸ ${seed.title}`);
  const cover = await storeBlob(new Uint8Array(readFileSync(join(dir, seed.cover))), { owner: me });
  console.log(`  cover    ${cover.blobId}`);
  const { cover: _c, content: _f, contentType, ...input } = seed;
  const created = await run(createDropTx({ ...input, description: seed.description + NOTE, coverBlobId: cover.blobId }, me));
  const { dropId, capId } = createdIds(created.effects!.changedObjects, created.objectTypes ?? {});
  if (!dropId || !capId) throw new Error("create_drop returned no IDs");
  console.log(`  drop     ${dropId}`);
  const plaintext = new Uint8Array(readFileSync(join(dir, seed.content)));
  const ciphertext = await encryptForDrop(seal, dropId, plaintext);
  const content = await storeBlob(ciphertext, { owner: me });
  console.log(`  content  ${content.blobId} (${ciphertext.length} bytes encrypted)`);
  await run(publishDropTx({ capId, dropId, contentBlobId: content.blobId, contentType, contentSize: plaintext.length }));
  console.log("  ✓ live");
}
