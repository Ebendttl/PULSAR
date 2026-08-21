// Programmable transaction builders for every PULSAR action.
import { coinWithBalance, Transaction } from "@mysten/sui/transactions";
import { CLOCK_ID, CONTRACT } from "./config.ts";

const target = (fn: string) => `${CONTRACT.packageId}::drop::${fn}` as const;

export interface CreateDropInput {
  title: string;
  artist: string;
  description: string;
  category: number;
  coverBlobId: string;
  price: bigint;
  supply: number;
  perWalletLimit: number;
  startsAt: number;
  endsAt: number;
  royaltyBps: number;
}

export function createDropTx(input: CreateDropInput, sender: string): Transaction {
  const tx = new Transaction();
  const cap = tx.moveCall({
    target: target("create_drop"),
    arguments: [
      tx.object(CONTRACT.protocolId),
      tx.pure.string(input.title),
      tx.pure.string(input.artist),
      tx.pure.string(input.description),
      tx.pure.u8(input.category),
      tx.pure.string(input.coverBlobId),
      tx.pure.u64(input.price),
      tx.pure.u64(input.supply),
      tx.pure.u64(input.perWalletLimit),
      tx.pure.u64(input.startsAt),
      tx.pure.u64(input.endsAt),
      tx.pure.u64(input.royaltyBps),
      tx.object(CLOCK_ID),
    ],
  });
  tx.transferObjects([cap], sender);
  return tx;
}

export function publishDropTx(input: {
  capId: string;
  dropId: string;
  contentBlobId: string;
  contentType: string;
  contentSize: number;
}): Transaction {
  const tx = new Transaction();
  tx.moveCall({
    target: target("publish"),
    arguments: [
      tx.object(input.capId),
      tx.object(input.dropId),
      tx.pure.string(input.contentBlobId),
      tx.pure.string(input.contentType),
      tx.pure.u64(input.contentSize),
    ],
  });
  return tx;
}

/**
 * Mints the next pass. When gas is sponsored the gas coin belongs to the
 * sponsor, so payment must come from the buyer's own coins.
 */
export function mintTx(input: { dropId: string; price: bigint; sender: string; sponsored?: boolean }): Transaction {
  const tx = new Transaction();
  tx.setSenderIfNotSet(input.sender);
  const payment = coinWithBalance({ balance: input.price, useGasCoin: !input.sponsored });
  const pass = tx.moveCall({
    target: target("mint"),
    arguments: [tx.object(input.dropId), tx.object(CONTRACT.protocolId), payment, tx.object(CLOCK_ID)],
  });
  tx.transferObjects([pass], input.sender);
  return tx;
}

export function withdrawTx(input: { capId: string; dropId: string; recipient: string }): Transaction {
  const tx = new Transaction();
  const coin = tx.moveCall({
    target: target("withdraw"),
    arguments: [tx.object(input.capId), tx.object(input.dropId)],
  });
  tx.transferObjects([coin], input.recipient);
  return tx;
}

export function setPausedTx(input: { capId: string; dropId: string; paused: boolean }): Transaction {
  const tx = new Transaction();
  tx.moveCall({
    target: target("set_paused"),
    arguments: [tx.object(input.capId), tx.object(input.dropId), tx.pure.bool(input.paused)],
  });
  return tx;
}

/** Move call targets the gas sponsor is allowed to pay for. */
export const SPONSORABLE_TARGETS = ["create_drop", "publish", "mint", "withdraw", "set_paused"].map(target);
