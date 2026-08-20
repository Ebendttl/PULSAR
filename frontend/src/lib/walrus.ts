// Walrus storage over the public HTTP API, with publisher failover.
import { WALRUS } from "./config.ts";

export interface StoredBlob {
  blobId: string;
  /** Sui object ID of the Blob, owned by `owner` when one was given. */
  objectId?: string;
  publisher: string;
}

interface StoreOptions {
  /** Address that receives the Walrus Blob object (the creator). */
  owner?: string;
  epochs?: number;
  publishers?: readonly string[];
  timeoutMs?: number;
  onAttempt?: (publisher: string, attempt: number) => void;
}

interface PublisherResponse {
  newlyCreated?: { blobObject: { id: string; blobId: string } };
  alreadyCertified?: { blobId: string; object?: string };
}

export function parsePublisherResponse(body: PublisherResponse, publisher: string): StoredBlob {
  if (body.newlyCreated) {
    return { blobId: body.newlyCreated.blobObject.blobId, objectId: body.newlyCreated.blobObject.id, publisher };
  }
  if (body.alreadyCertified) {
    return { blobId: body.alreadyCertified.blobId, objectId: body.alreadyCertified.object, publisher };
  }
  throw new Error("Unexpected Walrus publisher response");
}

/** Rotates the list so load spreads across publishers between uploads. */
export function publisherOrder(publishers: readonly string[], seed = Math.random()): string[] {
  const start = Math.floor(seed * publishers.length) % Math.max(publishers.length, 1);
  return [...publishers.slice(start), ...publishers.slice(0, start)];
}

export async function storeBlob(data: Blob | Uint8Array, options: StoreOptions = {}): Promise<StoredBlob> {
  const body = data instanceof Uint8Array ? new Blob([data as Uint8Array<ArrayBuffer>]) : data;
  if (body.size > WALRUS.maxBytes) {
    throw new Error(`Files are limited to ${WALRUS.maxBytes / 1024 / 1024} MB on testnet.`);
  }

  const params = new URLSearchParams({ epochs: String(options.epochs ?? WALRUS.epochs) });
  if (options.owner) params.set("send_object_to", options.owner);

  const errors: string[] = [];
  const order = publisherOrder(options.publishers ?? WALRUS.publishers);
  for (const [attempt, publisher] of order.entries()) {
    options.onAttempt?.(publisher, attempt);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 90_000);
    try {
      const response = await fetch(`${publisher}/v1/blobs?${params}`, {
        method: "PUT",
        body,
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 120)}`);
      return parsePublisherResponse(await response.json(), publisher);
    } catch (error) {
      errors.push(`${new URL(publisher).host}: ${error instanceof Error ? error.message : error}`);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(`All Walrus publishers failed.\n${errors.join("\n")}`);
}

export function blobUrl(blobId: string): string {
  return `${WALRUS.aggregator}/v1/blobs/${encodeURIComponent(blobId)}`;
}

export async function readBlob(blobId: string): Promise<Uint8Array> {
  const response = await fetch(blobUrl(blobId));
  if (!response.ok) throw new Error(`Walrus read failed (${response.status})`);
  return new Uint8Array(await response.arrayBuffer());
}
