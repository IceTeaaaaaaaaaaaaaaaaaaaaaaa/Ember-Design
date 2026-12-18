import { describe, expect, it } from "vitest";
import { evalNum, normHex } from "./Fields";

describe("evalNum", () => {
  it("reads plain numbers", () => expect(evalNum("42", 0)).toBe(42));
  it("does arithmetic", () => expect(evalNum("100+20*2", 0)).toBe(140));
  it("applies a leading operator to the current value", () => expect(evalNum("*2", 30)).toBe(60));
  it("keeps negatives", () => expect(evalNum("-5", 10)).toBe(-5));
  it("drops percent signs", () => expect(evalNum("50%", 0)).toBe(50));
  it("refuses code", () => expect(evalNum("alert(1)", 0)).toBeNull());
});

describe("normHex", () => {
  it("expands three digits", () => expect(normHex("#f80")).toBe("FF8800"));
  it("repeats one byte as grey", () => expect(normHex("3")).toBe("333333"));
  it("rejects junk", () => expect(normHex("zz")).toBeNull());
  it("uppercases", () => expect(normHex("ff9f0a")).toBe("FF9F0A"));
});
