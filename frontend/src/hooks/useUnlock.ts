// Decrypts drop content for the connected account.
//
// One SealClient per account: the client caches derived keys, so sharing it
// across a wallet switch would let the second account read the first one's
// unlocked content in the same tab.
import { useCurrentAccount, useDAppKit } from "@mysten/dapp-kit-react";
import type { SessionKey } from "@mysten/seal";
import { useCallback, useMemo, useRef } from "react";
import { grpc } from "../app/clients.ts";
import type { Drop } from "../lib/models.ts";
import { createSealClient, createSessionKey, decryptDrop, type AccessProof } from "../lib/seal.ts";
import { readBlob } from "../lib/walrus.ts";

export interface Unlocked {
  url: string;
  bytes: Uint8Array;
  contentType: string;
}

export function useUnlock() {
  const account = useCurrentAccount();
  const dAppKit = useDAppKit();
  const address = account?.address;
  const seal = useMemo(() => (address ? createSealClient(grpc) : null), [address]);
  const session = useRef<{ address: string; key: SessionKey } | null>(null);

  const unlock = useCallback(
    async (drop: Drop, proof: AccessProof): Promise<Unlocked> => {
      if (!address || !seal) throw new Error("Connect a wallet first.");

      if (!session.current || session.current.address !== address || session.current.key.isExpired()) {
        const key = await createSessionKey(grpc, address, async (message) => {
          const { signature } = await dAppKit.signPersonalMessage({ message });
          return signature;
        });
        session.current = { address, key };
      }

      const ciphertext = await readBlob(drop.contentBlobId);
      const bytes = await decryptDrop({
        seal,
        suiClient: grpc,
        sessionKey: session.current.key,
        dropId: drop.id,
        proof,
        ciphertext,
      });
      const contentType = drop.contentType || "application/octet-stream";
      const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: contentType }));
      return { url, bytes, contentType };
    },
    [address, dAppKit, seal],
  );

  return { unlock };
}
