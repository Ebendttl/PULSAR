// App-level models decoded from on-chain BCS, plus pure derivations.
import { CreatorCapBcs, DropBcs, PassBcs, PassMintedBcs, ProtocolBcs } from "./bcs.ts";
import { CATEGORIES, type Category } from "./config.ts";

export interface Drop {
  id: string;
  creator: string;
  title: string;
  artist: string;
  description: string;
  category: Category;
  coverBlobId: string;
  contentBlobId: string;
  contentType: string;
  contentSize: number;
  price: bigint;
  supply: number;
  minted: number;
  perWalletLimit: number;
  startsAt: number;
  endsAt: number;
  royaltyBps: number;
  isLive: boolean;
  paused: boolean;
  createdAt: number;
  revenue: bigint;
  grossSales: bigint;
  royaltiesEarned: bigint;
  collectors: number;
}

export interface Pass {
  id: string;
  dropId: string;
  edition: number;
  title: string;
  artist: string;
  coverBlobId: string;
  mintedAt: number;
}

export interface CreatorCap {
  id: string;
  dropId: string;
}

export interface ProtocolStats {
  feeBps: number;
  totalDrops: number;
  totalPasses: number;
  totalVolume: bigint;
}

export interface MintEvent {
  dropId: string;
  passId: string;
  buyer: string;
  edition: number;
  price: bigint;
  timestamp: number;
  digest: string;
}

export function parseDrop(content: Uint8Array): Drop {
  const d = DropBcs.parse(content);
  return {
    id: d.id,
    creator: d.creator,
    title: d.title,
    artist: d.artist,
    description: d.description,
    category: CATEGORIES[d.category] ?? "Other",
    coverBlobId: d.cover_blob_id,
    contentBlobId: d.content_blob_id,
    contentType: d.content_type,
    contentSize: Number(d.content_size),
    price: BigInt(d.price),
    supply: Number(d.supply),
    minted: Number(d.minted),
    perWalletLimit: Number(d.per_wallet_limit),
    startsAt: Number(d.starts_at_ms),
    endsAt: Number(d.ends_at_ms),
    royaltyBps: Number(d.royalty_bps),
    isLive: d.status === 1,
    paused: d.paused,
    createdAt: Number(d.created_at_ms),
    revenue: BigInt(d.revenue.value),
    grossSales: BigInt(d.gross_sales),
    royaltiesEarned: BigInt(d.royalties_earned),
    collectors: Number(d.collectors),
  };
}

export function parsePass(content: Uint8Array): Pass {
  const p = PassBcs.parse(content);
  return {
    id: p.id,
    dropId: p.drop_id,
    edition: Number(p.edition),
    title: p.title,
    artist: p.artist,
    coverBlobId: p.cover_blob_id,
    mintedAt: Number(p.minted_at_ms),
  };
}

export function parseCreatorCap(content: Uint8Array): CreatorCap {
  const c = CreatorCapBcs.parse(content);
  return { id: c.id, dropId: c.drop_id };
}

export function parseProtocol(content: Uint8Array): ProtocolStats {
  const p = ProtocolBcs.parse(content);
  return {
    feeBps: Number(p.fee_bps),
    totalDrops: Number(p.total_drops),
    totalPasses: Number(p.total_passes),
    totalVolume: BigInt(p.total_volume),
  };
}

export function parseMintEvent(bcsBytes: Uint8Array, digest: string): MintEvent {
  const e = PassMintedBcs.parse(bcsBytes);
  return {
    dropId: e.drop_id,
    passId: e.pass_id,
    buyer: e.buyer,
    edition: Number(e.edition),
    price: BigInt(e.price),
    timestamp: Number(e.timestamp_ms),
    digest,
  };
}

/**
 * Drops created by scripts/e2e.ts stay on-chain (the protocol is
 * permissionless) but are kept out of discovery surfaces.
 */
export function isTestDrop(drop: Pick<Drop, "title" | "artist">): boolean {
  return drop.title.startsWith("[e2e]") || drop.artist === "PULSAR CI";
}

export type Phase = "draft" | "upcoming" | "live" | "paused" | "soldout" | "ended";

export function dropPhase(drop: Drop, now: number): Phase {
  if (!drop.isLive) return "draft";
  if (drop.minted >= drop.supply) return "soldout";
  if (drop.endsAt !== 0 && now >= drop.endsAt) return "ended";
  if (now < drop.startsAt) return "upcoming";
  if (drop.paused) return "paused";
  return "live";
}

export const PHASE_LABEL: Record<Phase, string> = {
  draft: "Draft",
  upcoming: "Upcoming",
  live: "Live now",
  paused: "Paused",
  soldout: "Sold out",
  ended: "Ended",
};

export function mediaKind(contentType: string): "audio" | "video" | "image" | "pdf" | "text" | "file" {
  if (contentType.startsWith("audio/")) return "audio";
  if (contentType.startsWith("video/")) return "video";
  if (contentType.startsWith("image/")) return "image";
  if (contentType === "application/pdf") return "pdf";
  if (contentType.startsWith("text/") || contentType === "application/json") return "text";
  return "file";
}
