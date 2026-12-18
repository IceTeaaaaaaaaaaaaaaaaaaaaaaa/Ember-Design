import { describe, expect, it } from "vitest";
import { rank, score } from "./search";

describe("rank", () => {
  const items = ["Rectangle", "Remove fill", "Frame selection", "Zoom to fit", "Bring to front"];
  it("puts prefix matches first", () => {
    expect(rank(items, "re", (s) => s)[0]).toBe("Rectangle");
  });
  it("matches word starts", () => {
    expect(rank(items, "fit", (s) => s)[0]).toBe("Zoom to fit");
  });
  it("drops non-matches", () => {
    expect(rank(items, "qqq", (s) => s)).toEqual([]);
  });
  it("matches letters in order", () => {
    expect(score("bring to front", "btf")).toBeGreaterThan(0);
  });
  it("keeps everything for an empty query", () => {
    expect(rank(items, "  ", (s) => s)).toHaveLength(items.length);
  });
});
