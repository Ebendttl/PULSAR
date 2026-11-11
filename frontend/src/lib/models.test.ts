import { describe, expect, it } from "vitest";
import { DropBcs, PassMintedBcs } from "./bcs.ts";
import { dropPhase, isTestDrop, mediaKind, parseDrop, parseMintEvent, type Drop } from "./models.ts";

const ID = `0x${"ab".repeat(32)}`;
const ADDR = `0x${"cd".repeat(32)}`;

function encodeDrop(overrides: Partial<Parameters<typeof DropBcs.serialize>[0]> = {}) {
  return DropBcs.serialize({
    id: ID,
    creator: ADDR,
    title: "Lagos Nights",
    artist: "Ayo",
    description: "EP",
    category: 0,
    cover_blob_id: "cover",
    content_blob_id: "content",
    content_type: "audio/mpeg",
    content_size: 4200n,
    price: 2_000_000_000n,
    supply: 50n,
    minted: 3n,
    per_wallet_limit: 2n,
    starts_at_ms: 1_000n,
    ends_at_ms: 0n,
    royalty_bps: 1000n,
    status: 1,
    paused: false,
    created_at_ms: 500n,
    revenue: { value: 5_850_000_000n },
    gross_sales: 6_000_000_000n,
    royalties_earned: 0n,
    collectors: 2n,
    mints_by: { id: `0x${"ef".repeat(32)}`, size: 2n },
    ...overrides,
  }).toBytes();
}

describe("parseDrop", () => {
  it("decodes the on-chain BCS layout", () => {
    const drop = parseDrop(encodeDrop());
    expect(drop).toMatchObject({
      id: ID,
      creator: ADDR,
      title: "Lagos Nights",
      category: "Music",
      price: 2_000_000_000n,
      supply: 50,
      minted: 3,
      isLive: true,
      revenue: 5_850_000_000n,
      collectors: 2,
    });
  });

  it("maps unknown categories to Other", () => {
    expect(parseDrop(encodeDrop({ category: 9 })).category).toBe("Other");
  });
});

describe("parseMintEvent", () => {
  it("decodes PassMinted", () => {
    const bytes = PassMintedBcs.serialize({
      drop_id: ID,
      pass_id: ADDR,
      buyer: ADDR,
      edition: 7n,
      price: 0n,
      fee: 0n,
      timestamp_ms: 123n,
    }).toBytes();
    expect(parseMintEvent(bytes, "digest")).toEqual({
      dropId: ID,
      passId: ADDR,
      buyer: ADDR,
      edition: 7,
      price: 0n,
      timestamp: 123,
      digest: "digest",
    });
  });
});

describe("dropPhase", () => {
  const base = parseDrop(encodeDrop());
  const at = (patch: Partial<Drop>, now = 2_000) => dropPhase({ ...base, ...patch }, now);

  it("follows the same rules as drop::mint", () => {
    expect(at({ isLive: false })).toBe("draft");
    expect(at({}, 999)).toBe("upcoming");
    expect(at({})).toBe("live");
    expect(at({ paused: true })).toBe("paused");
    expect(at({ minted: 50 })).toBe("soldout");
    expect(at({ endsAt: 1_500 })).toBe("ended");
  });

  it("prefers sold out over paused", () => {
    expect(at({ minted: 50, paused: true })).toBe("soldout");
  });
});

describe("misc", () => {
  it("classifies media", () => {
    expect(mediaKind("audio/wav")).toBe("audio");
    expect(mediaKind("video/mp4")).toBe("video");
    expect(mediaKind("image/png")).toBe("image");
    expect(mediaKind("application/pdf")).toBe("pdf");
    expect(mediaKind("text/plain")).toBe("text");
    expect(mediaKind("application/zip")).toBe("file");
  });

  it("flags CI drops", () => {
    expect(isTestDrop({ title: "[e2e] Signal", artist: "x" })).toBe(true);
    expect(isTestDrop({ title: "Signal", artist: "PULSAR CI" })).toBe(true);
    expect(isTestDrop({ title: "Danfo Dreams", artist: "Ìfẹ́ Collective" })).toBe(false);
  });
});
