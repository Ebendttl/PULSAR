import { describe, expect, it } from "vitest";
import { fromHex } from "@mysten/sui/utils";
import { hash32, signature } from "./art.ts";
import { friendlyError } from "./errors.ts";
import { contentIdentity } from "./seal.ts";
import { parsePublisherResponse, publisherOrder } from "./walrus.ts";

describe("art", () => {
  it("is deterministic per seed and varies across seeds", () => {
    expect(signature("0xabc")).toEqual(signature("0xabc"));
    expect(hash32("0xabc")).not.toBe(hash32("0xabd"));
    const palettes = new Set(Array.from({ length: 40 }, (_, i) => signature(`0x${i}`).primary));
    expect(palettes.size).toBeGreaterThan(3);
  });
});

describe("seal identity", () => {
  it("prefixes the identity with the drop ID bytes", () => {
    const dropId = `0x${"12".repeat(32)}`;
    const id = fromHex(contentIdentity(dropId, new Uint8Array([9, 9])));
    expect(id.length).toBe(34);
    expect(Array.from(id.slice(0, 32))).toEqual(Array.from(fromHex(dropId)));
    expect(Array.from(id.slice(32))).toEqual([9, 9]);
  });

  it("uses a fresh random nonce by default", () => {
    const dropId = `0x${"12".repeat(32)}`;
    expect(contentIdentity(dropId)).not.toBe(contentIdentity(dropId));
  });
});

describe("walrus", () => {
  it("parses newly created and already certified responses", () => {
    expect(parsePublisherResponse({ newlyCreated: { blobObject: { id: "0x1", blobId: "b1" } } }, "p")).toEqual({
      blobId: "b1",
      objectId: "0x1",
      publisher: "p",
    });
    expect(parsePublisherResponse({ alreadyCertified: { blobId: "b2" } }, "p").blobId).toBe("b2");
    expect(() => parsePublisherResponse({}, "p")).toThrow();
  });

  it("rotates publishers but keeps every one", () => {
    const list = ["a", "b", "c", "d"];
    expect(publisherOrder(list, 0)).toEqual(["a", "b", "c", "d"]);
    expect(publisherOrder(list, 0.5)).toEqual(["c", "d", "a", "b"]);
    expect([...publisherOrder(list, 0.99)].sort()).toEqual(list);
  });
});

describe("friendlyError", () => {
  it("maps Move aborts from the drop module", () => {
    expect(friendlyError(new Error("MoveAbort in 1st command, abort code: 15, in '0xabc::drop::mint'"))).toMatch(/Sold out/);
    expect(friendlyError(new Error("abort code: 17 ::drop::"))).toMatch(/per-wallet limit/);
  });

  it("recognises wallet rejection and network failures", () => {
    expect(friendlyError(new Error("User rejected the request"))).toMatch(/cancelled/);
    expect(friendlyError(new TypeError("Failed to fetch"))).toMatch(/Network/);
  });
});
