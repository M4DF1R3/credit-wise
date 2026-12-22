import { describe, expect, it } from "vitest";
import { applyAiResults, resolveLocally } from "./pipeline";

describe("resolveLocally", () => {
  it("checks override, then cache, then rules", () => {
    const { resolved, unknown } = resolveLocally(["TIM HORTONS", "NETFLIX COM", "JOES SHOP", "MYSTERY CO", "ESSO"], {
      overrides: new Map([["TIM HORTONS", "groceries"]]),
      cache: new Map([
        ["TIM HORTONS", "other"],
        ["NETFLIX COM", "entertainment"],
        ["JOES SHOP", "shopping"],
      ]),
    });
    expect(resolved.get("TIM HORTONS")).toEqual({ category: "groceries", source: "override" });
    expect(resolved.get("NETFLIX COM")).toEqual({ category: "entertainment", source: "cache" });
    expect(resolved.get("JOES SHOP")).toEqual({ category: "shopping", source: "cache" });
    expect(resolved.get("ESSO")).toEqual({ category: "transportation", source: "rule" });
    expect(unknown).toEqual(["MYSTERY CO"]);
  });

  it("lists each unknown merchant once and never sends an empty one", () => {
    const { unknown, resolved } = resolveLocally(["A CO", "A CO", ""], { overrides: new Map(), cache: new Map() });
    expect(unknown).toEqual(["A CO"]);
    expect(resolved.get("")).toEqual({ category: null, source: "none" });
  });
});

describe("applyAiResults", () => {
  it("fills answers and leaves the rest uncategorized", () => {
    const out = applyAiResults(new Map(), ["A CO", "B CO"], new Map([["A CO", "health"]]));
    expect(out.get("A CO")).toEqual({ category: "health", source: "ai" });
    expect(out.get("B CO")).toEqual({ category: null, source: "none" });
  });
});
