// The five-step creator launch pipeline.
//
//   cover    upload public cover art to Walrus
//   create   create_drop on Sui (draft) -> we learn the drop ID
//   encrypt  Seal-encrypt the work under an identity prefixed by that ID
//   store    upload the ciphertext to Walrus
//   publish  attach the blob on-chain and go live
//
// Steps 3–5 are exposed separately as `finish`, so a draft whose launch was
// interrupted can be completed later from the studio.
import { useCurrentAccount } from "@mysten/dapp-kit-react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { grpc } from "../app/clients.ts";
import { createdIds } from "../lib/queries.ts";
import { createSealClient, encryptForDrop } from "../lib/seal.ts";
import { createDropTx, publishDropTx, type CreateDropInput } from "../lib/transactions.ts";
import { storeBlob } from "../lib/walrus.ts";
import { keys } from "./data.ts";
import { useExecute } from "./useExecute.ts";

export const LAUNCH_STEPS = [
  { id: "cover", label: "Upload cover to Walrus" },
  { id: "create", label: "Create drop on Sui" },
  { id: "encrypt", label: "Encrypt the work with Seal" },
  { id: "store", label: "Store ciphertext on Walrus" },
  { id: "publish", label: "Publish and go live" },
] as const;

export type LaunchStepId = (typeof LAUNCH_STEPS)[number]["id"];
export type StepState = "idle" | "active" | "done" | "error";
type Progress = Record<LaunchStepId, StepState>;

const idle = (): Progress => ({ cover: "idle", create: "idle", encrypt: "idle", store: "idle", publish: "idle" });

export function useLaunch() {
  const account = useCurrentAccount();
  const { execute } = useExecute();
  const queryClient = useQueryClient();
  const seal = useMemo(() => createSealClient(grpc), []);
  const [progress, setProgress] = useState<Progress>(idle);
  const [detail, setDetail] = useState("");

  const run = useCallback(async <T,>(step: LaunchStepId, work: () => Promise<T>): Promise<T> => {
    setProgress((p) => ({ ...p, [step]: "active" }));
    try {
      const result = await work();
      setProgress((p) => ({ ...p, [step]: "done" }));
      return result;
    } catch (error) {
      setProgress((p) => ({ ...p, [step]: "error" }));
      throw error;
    }
  }, []);

  const finish = useCallback(
    async (args: { dropId: string; capId: string; content: File }) => {
      if (!account) throw new Error("Connect a wallet first.");
      const plaintext = new Uint8Array(await args.content.arrayBuffer());
      const ciphertext = await run("encrypt", () => encryptForDrop(seal, args.dropId, plaintext));
      const stored = await run("store", () =>
        storeBlob(ciphertext, {
          owner: account.address,
          onAttempt: (publisher) => setDetail(`via ${new URL(publisher).host}`),
        }),
      );
      setDetail("");
      await run("publish", () =>
        execute(() =>
          publishDropTx({
            capId: args.capId,
            dropId: args.dropId,
            contentBlobId: stored.blobId,
            contentType: args.content.type || "application/octet-stream",
            contentSize: plaintext.length,
          }),
        ),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.drops }),
        queryClient.invalidateQueries({ queryKey: keys.drop(args.dropId) }),
        queryClient.invalidateQueries({ queryKey: keys.protocol }),
      ]);
    },
    [account, execute, queryClient, run, seal],
  );

  const launch = useCallback(
    async (input: Omit<CreateDropInput, "coverBlobId">, cover: File, content: File): Promise<string> => {
      if (!account) throw new Error("Connect a wallet first.");
      setProgress(idle());
      const coverBlob = await run("cover", () =>
        storeBlob(cover, { owner: account.address, onAttempt: (p) => setDetail(`via ${new URL(p).host}`) }),
      );
      setDetail("");
      const created = await run("create", () =>
        execute(() => createDropTx({ ...input, coverBlobId: coverBlob.blobId }, account.address)),
      );
      const { dropId, capId } = createdIds(created.changedObjects, created.objectTypes);
      if (!dropId || !capId) throw new Error("Drop was created but its IDs were not found. Check the studio.");
      queryClient.invalidateQueries({ queryKey: keys.caps(account.address) });
      await finish({ dropId, capId, content });
      return dropId;
    },
    [account, execute, finish, queryClient, run],
  );

  return { launch, finish, progress, detail, reset: () => setProgress(idle()) };
}
