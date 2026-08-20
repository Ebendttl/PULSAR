// Seal threshold encryption for drop content.
//
// Identity = drop object ID (32 bytes) || random nonce. The on-chain policy
// checks that prefix, so ciphertext for one drop can only ever be unlocked
// by holders of that drop's pass (or its creator).
import { EncryptedObject, SealClient, SessionKey } from "@mysten/seal";
import type { ClientWithCoreApi } from "@mysten/sui/client";
import { Transaction } from "@mysten/sui/transactions";
import { fromHex, toHex } from "@mysten/sui/utils";
import { CONTRACT, SEAL } from "./config.ts";

export function createSealClient(suiClient: ClientWithCoreApi): SealClient {
  return new SealClient({ suiClient, serverConfigs: [...SEAL.servers], verifyKeyServers: false });
}

export function contentIdentity(dropId: string, nonce: Uint8Array = crypto.getRandomValues(new Uint8Array(16))): string {
  const prefix = fromHex(dropId);
  const id = new Uint8Array(prefix.length + nonce.length);
  id.set(prefix);
  id.set(nonce, prefix.length);
  return toHex(id);
}

export async function encryptForDrop(seal: SealClient, dropId: string, data: Uint8Array): Promise<Uint8Array> {
  const { encryptedObject } = await seal.encrypt({
    threshold: SEAL.threshold,
    packageId: CONTRACT.packageId,
    id: contentIdentity(dropId),
    data,
  });
  return encryptedObject;
}

export async function createSessionKey(
  suiClient: ClientWithCoreApi,
  address: string,
  sign: (message: Uint8Array) => Promise<string>,
): Promise<SessionKey> {
  const sessionKey = await SessionKey.create({
    address,
    packageId: CONTRACT.packageId,
    ttlMin: SEAL.sessionTtlMin,
    suiClient,
  });
  await sessionKey.setPersonalMessageSignature(await sign(sessionKey.getPersonalMessage()));
  return sessionKey;
}

/** Proof of access: a pass the sender owns, or the drop's creator cap. */
export type AccessProof = { kind: "pass"; passId: string } | { kind: "creator"; capId: string };

export async function decryptDrop(args: {
  seal: SealClient;
  suiClient: ClientWithCoreApi;
  sessionKey: SessionKey;
  dropId: string;
  proof: AccessProof;
  ciphertext: Uint8Array;
}): Promise<Uint8Array> {
  const { id } = EncryptedObject.parse(args.ciphertext);
  const tx = new Transaction();
  tx.moveCall({
    target: `${CONTRACT.packageId}::drop::${args.proof.kind === "pass" ? "seal_approve" : "seal_approve_creator"}`,
    arguments: [
      tx.pure.vector("u8", fromHex(id)),
      tx.object(args.proof.kind === "pass" ? args.proof.passId : args.proof.capId),
      tx.object(args.dropId),
    ],
  });
  const txBytes = await tx.build({ client: args.suiClient, onlyTransactionKind: true });
  return args.seal.decrypt({ data: args.ciphertext, sessionKey: args.sessionKey, txBytes });
}
