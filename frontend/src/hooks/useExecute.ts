// Signs and executes a transaction, gas-sponsored when the server offers it.
//
// Sponsored flow: build the transaction *kind*, have /api/sponsor wrap it
// with Enoki-paid gas, sign the result in the wallet, submit via
// /api/execute. If sponsorship is off or refuses, fall back to the wallet
// paying its own gas, so a sponsor outage never blocks a mint.
import { useCurrentAccount, useDAppKit } from "@mysten/dapp-kit-react";
import type { Transaction } from "@mysten/sui/transactions";
import { toBase64 } from "@mysten/sui/utils";
import { useCallback } from "react";
import { grpc } from "../app/clients.ts";
import { useHealth } from "./data.ts";

export interface Executed {
  digest: string;
  changedObjects: { objectId: string; idOperation: string }[];
  objectTypes: Record<string, string>;
  sponsored: boolean;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error ?? `${url} failed (${response.status})`);
  return json as T;
}

export function useExecute() {
  const dAppKit = useDAppKit();
  const account = useCurrentAccount();
  const health = useHealth();
  const canSponsor = Boolean(health.data?.sponsorship);

  const execute = useCallback(
    async (build: (opts: { sponsored: boolean }) => Transaction): Promise<Executed> => {
      if (!account) throw new Error("Connect a wallet first.");
      let digest: string | null = null;
      let sponsored = false;

      if (canSponsor) {
        try {
          const tx = build({ sponsored: true });
          tx.setSender(account.address);
          const kind = await tx.build({ client: grpc, onlyTransactionKind: true });
          const { bytes, digest: sponsoredDigest } = await postJson<{ bytes: string; digest: string }>("/api/sponsor", {
            sender: account.address,
            transactionKindBytes: toBase64(kind),
          });
          const { signature } = await dAppKit.signTransaction({ transaction: bytes });
          ({ digest } = await postJson<{ digest: string }>("/api/execute", { digest: sponsoredDigest, signature }));
          sponsored = true;
        } catch (error) {
          // User rejection should not silently retry with their own gas.
          if (error instanceof Error && /reject|denied|cancel/i.test(error.message)) throw error;
          console.warn("Sponsorship unavailable, paying own gas:", error);
        }
      }

      if (!digest) {
        const result = await dAppKit.signAndExecuteTransaction({ transaction: build({ sponsored: false }) });
        if (result.FailedTransaction) {
          throw new Error(result.FailedTransaction.status.error?.message ?? "Transaction failed");
        }
        digest = result.Transaction.digest;
      }

      const settled = await grpc.waitForTransaction({ digest, include: { effects: true, objectTypes: true } });
      const txn = settled.Transaction ?? settled.FailedTransaction;
      if (!settled.Transaction) {
        throw new Error(txn?.status.error?.message ?? "Transaction failed");
      }
      return {
        digest,
        changedObjects: txn.effects?.changedObjects ?? [],
        objectTypes: txn.objectTypes ?? {},
        sponsored,
      };
    },
    [account, canSponsor, dAppKit],
  );

  return { execute, canSponsor };
}
