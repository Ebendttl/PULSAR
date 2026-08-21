// Read paths. Objects are fetched over gRPC and decoded from BCS; event
// history comes from GraphQL, which returns complete pages.
import type { ClientWithCoreApi, SuiClientTypes } from "@mysten/sui/client";
import { DropCreatedBcs } from "./bcs.ts";
import { CONTRACT, TYPES } from "./config.ts";
import {
  parseCreatorCap,
  parseDrop,
  parseMintEvent,
  parsePass,
  parseProtocol,
  type CreatorCap,
  type Drop,
  type MintEvent,
  type Pass,
  type ProtocolStats,
} from "./models.ts";

export async function getDrops(client: ClientWithCoreApi, ids: string[]): Promise<Drop[]> {
  const drops: Drop[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const { objects } = await client.core.getObjects({ objectIds: ids.slice(i, i + 50), include: { content: true } });
    for (const object of objects) {
      if (!(object instanceof Error) && object.content) drops.push(parseDrop(object.content));
    }
  }
  return drops;
}

export async function getDrop(client: ClientWithCoreApi, id: string): Promise<Drop | null> {
  const [drop] = await getDrops(client, [id]);
  return drop ?? null;
}

/** Every drop ever created, newest first, discovered via DropCreated events. */
export async function listDrops(events: ClientWithCoreApi, objects: ClientWithCoreApi, max = 200): Promise<Drop[]> {
  const ids: string[] = [];
  let before: string | null = null;
  do {
    const page: SuiClientTypes.ListEventsResponse = await events.core.listEvents({
      filter: { eventType: TYPES.dropCreated },
      limit: 50,
      ...(before ? { before } : { order: "descending" as const }),
    });
    for (const event of page.events) ids.push(DropCreatedBcs.parse(event.bcs).drop_id);
    before = page.hasNextPage ? page.endCursor : null;
  } while (before && ids.length < max);
  return getDrops(objects, ids);
}

export async function listMints(events: ClientWithCoreApi, limit = 50): Promise<MintEvent[]> {
  const page = await events.core.listEvents({
    filter: { eventType: TYPES.passMinted },
    limit,
    order: "descending",
  });
  return page.events.map((event) => parseMintEvent(event.bcs, event.transactionDigest));
}

async function listOwned<T>(
  client: ClientWithCoreApi,
  owner: string,
  type: string,
  parse: (content: Uint8Array) => T,
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const page: SuiClientTypes.ListOwnedObjectsResponse<{ content: true }> = await client.core.listOwnedObjects({ owner, type, cursor, limit: 50, include: { content: true } });
    for (const object of page.objects) if (object.content) items.push(parse(object.content));
    cursor = page.hasNextPage ? page.cursor : null;
  } while (cursor);
  return items;
}

export const listPasses = (client: ClientWithCoreApi, owner: string): Promise<Pass[]> =>
  listOwned(client, owner, TYPES.pass, parsePass);

export const listCreatorCaps = (client: ClientWithCoreApi, owner: string): Promise<CreatorCap[]> =>
  listOwned(client, owner, TYPES.creatorCap, parseCreatorCap);

export async function getProtocolStats(client: ClientWithCoreApi): Promise<ProtocolStats> {
  const { object } = await client.core.getObject({ objectId: CONTRACT.protocolId, include: { content: true } });
  return parseProtocol(object.content);
}

/** Pulls the created Drop and CreatorCap IDs out of a create_drop result. */
export function createdIds(
  changedObjects: { objectId: string; idOperation: string }[],
  objectTypes: Record<string, string>,
): { dropId?: string; capId?: string } {
  const created = changedObjects.filter((o) => o.idOperation === "Created");
  return {
    dropId: created.find((o) => objectTypes[o.objectId] === TYPES.drop)?.objectId,
    capId: created.find((o) => objectTypes[o.objectId] === TYPES.creatorCap)?.objectId,
  };
}
