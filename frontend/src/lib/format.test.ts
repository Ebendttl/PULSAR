import { describe, expect, it } from "vitest";
import { bpsToPercent, countdownParts, formatBytes, formatSui, parseSui, shortAddress, timeAgo } from "./format.ts";

describe("formatSui", () => {
  it("formats whole, fractional and zero amounts", () => {
    expect(formatSui(0n)).toBe("0");
    expect(formatSui(1_000_000_000n)).toBe("1");
    expect(formatSui(1_500_000_000n)).toBe("1.5");
    expect(formatSui(100_000n)).toBe("0.0001");
    expect(formatSui(1_234_567_890_000n)).toBe("1,234.5678");
  });

  it("respects maxDecimals without rounding up", () => {
    expect(formatSui(1_999_999_999n, 2)).toBe("1.99");
  });
});

describe("parseSui", () => {
  it("round-trips with formatSui", () => {
    for (const s of ["0", "1", "0.5", "2.25", "0.000000001"]) {
      expect(formatSui(parseSui(s)!, 9)).toBe(s);
    }
  });

  it("rejects malformed input", () => {
    for (const s of ["", "abc", "-1", "1.0000000001", "1e9", ".5"]) expect(parseSui(s)).toBeNull();
  });
});

describe("helpers", () => {
  it("shortens addresses", () => {
    expect(shortAddress("0x1234567890abcdef")).toBe("0x1234…cdef");
    expect(shortAddress("0x12")).toBe("0x12");
  });

  it("formats bytes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(10 * 1024 * 1024)).toBe("10 MB");
  });

  it("describes elapsed time", () => {
    const now = 1_000_000_000;
    expect(timeAgo(now - 10_000, now)).toBe("just now");
    expect(timeAgo(now - 5 * 60_000, now)).toBe("5m ago");
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe("3h ago");
    expect(timeAgo(now - 2 * 86_400_000, now)).toBe("2d ago");
  });

  it("splits countdowns and clamps negatives", () => {
    expect(countdownParts(90_061_000)).toEqual({ d: 1, h: 1, m: 1, s: 1 });
    expect(countdownParts(-5)).toEqual({ d: 0, h: 0, m: 0, s: 0 });
  });

  it("renders basis points", () => {
    expect(bpsToPercent(250)).toBe("2.5%");
    expect(bpsToPercent(1000)).toBe("10%");
  });
});
