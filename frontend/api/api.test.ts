import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GET } from "./health.ts";
import { ALLOWED_TARGETS, allow, DEFAULT_PACKAGE_ID, POST, validate } from "./sponsor.ts";

const sender = `0x${"a1".repeat(32)}`;

describe("sponsor", () => {
  it("defaults to the committed testnet deployment", () => {
    const deployment = JSON.parse(readFileSync(new URL("../../deployments/testnet.json", import.meta.url), "utf8"));
    expect(DEFAULT_PACKAGE_ID).toBe(deployment.packageId);
  });

  it("only allows PULSAR entry points and coin::zero", () => {
    expect(ALLOWED_TARGETS.every((t) => t.includes("::drop::") || t === "0x2::coin::zero")).toBe(true);
    expect(ALLOWED_TARGETS.some((t) => t.includes("withdraw_fees"))).toBe(false);
  });

  it("validates input", () => {
    expect(validate(null)).toBeTypeOf("string");
    expect(validate({ sender: "0x1", transactionKindBytes: "AA==" })).toBe("Invalid sender");
    expect(validate({ sender, transactionKindBytes: "not base64!" })).toBe("Invalid transactionKindBytes");
    expect(validate({ sender, transactionKindBytes: "A".repeat(70_000) })).toBe("Transaction too large");
    expect(validate({ sender, transactionKindBytes: "AAEC" })).toEqual({ sender, transactionKindBytes: "AAEC" });
  });

  it("rate limits each sender", () => {
    const who = `0x${"b2".repeat(32)}`;
    const now = 1_000_000;
    for (let i = 0; i < 20; i++) expect(allow(who, now)).toBe(true);
    expect(allow(who, now)).toBe(false);
    expect(allow(who, now + 11 * 60_000)).toBe(true);
  });

  it("returns 501 when sponsorship is not configured", async () => {
    delete process.env.ENOKI_PRIVATE_KEY;
    const response = await POST(new Request("http://x/api/sponsor", { method: "POST", body: "{}" }));
    expect(response.status).toBe(501);
  });
});

describe("health", () => {
  it("reports sponsorship status", async () => {
    delete process.env.ENOKI_PRIVATE_KEY;
    expect(await GET().json()).toMatchObject({ ok: true, sponsorship: false });
  });
});
