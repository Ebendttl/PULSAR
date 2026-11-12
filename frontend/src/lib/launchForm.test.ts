import { describe, expect, it } from "vitest";
import { EMPTY_FORM, validateLaunch, type LaunchForm } from "./launchForm.ts";

const cover = new File([new Uint8Array(10)], "c.png", { type: "image/png" });
const content = new File([new Uint8Array(10)], "t.mp3", { type: "audio/mpeg" });
const valid: LaunchForm = { ...EMPTY_FORM, title: "Lagos Nights", artist: "Ayo", price: "1.5", supply: "100" };
const NOW = Date.parse("2026-12-02T12:00:00Z");

describe("validateLaunch", () => {
  it("builds create_drop input from a valid form", () => {
    const { errors, input } = validateLaunch(valid, { cover, content }, NOW);
    expect(errors).toEqual({});
    expect(input).toEqual({
      title: "Lagos Nights",
      artist: "Ayo",
      description: "",
      category: 0,
      price: 1_500_000_000n,
      supply: 100,
      perWalletLimit: 0,
      startsAt: 0,
      endsAt: 0,
      royaltyBps: 1000,
    });
  });

  it("requires title, artist and both files", () => {
    const { errors } = validateLaunch(EMPTY_FORM, {}, NOW);
    expect(Object.keys(errors).sort()).toEqual(["artist", "content", "cover", "title"]);
  });

  it("measures title length in UTF-8 bytes like Move does", () => {
    const { errors } = validateLaunch({ ...valid, title: "ẹ".repeat(30) }, { cover, content }, NOW);
    expect(errors.title).toBeDefined();
  });

  it("mirrors on-chain economic limits", () => {
    const check = (patch: Partial<LaunchForm>) => validateLaunch({ ...valid, ...patch }, { cover, content }, NOW).errors;
    expect(check({ supply: "0" }).supply).toBeDefined();
    expect(check({ supply: "100001" }).supply).toBeDefined();
    expect(check({ perWallet: "101" }).perWallet).toBeDefined();
    expect(check({ royalty: "20.5" }).royalty).toBeDefined();
    expect(check({ royalty: "20" }).royalty).toBeUndefined();
    expect(check({ price: "0" }).price).toBeDefined();
    expect(check({ price: "abc" }).price).toBeDefined();
  });

  it("allows free drops", () => {
    const { input } = validateLaunch({ ...valid, free: true, price: "" }, { cover, content }, NOW);
    expect(input?.price).toBe(0n);
  });

  it("validates the schedule", () => {
    const past = validateLaunch({ ...valid, scheduled: true, startsAt: "2020-01-01T00:00" }, { cover, content }, NOW);
    expect(past.errors.startsAt).toBeDefined();
    const inverted = validateLaunch(
      { ...valid, scheduled: true, startsAt: "2027-01-02T00:00", hasEnd: true, endsAt: "2027-01-01T00:00" },
      { cover, content },
      NOW,
    );
    expect(inverted.errors.endsAt).toBeDefined();
  });

  it("rejects a non-image cover", () => {
    const { errors } = validateLaunch(valid, { cover: content, content }, NOW);
    expect(errors.cover).toBeDefined();
  });
});
