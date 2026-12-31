import { describe, expect, it } from "vitest";
import { categoryName, isCategoryId, savedCategory } from "./categories";

describe("savedCategory", () => {
  it.each([
    ["gas", "transportation"],
    ["home", "shopping"],
    ["alcohol", "shopping"],
    ["gifts_donations", "shopping"],
  ])("moves the old %s category to %s", (old, now) => {
    expect(isCategoryId(old)).toBe(false);
    expect(savedCategory(old)).toBe(now);
    expect(isCategoryId(savedCategory(old))).toBe(true);
  });

  it("shows old gas rows as Gas & Transportation", () => {
    expect(categoryName(savedCategory("gas"))).toBe("Gas & Transportation");
  });

  it("keeps current categories, and null for none", () => {
    expect(savedCategory("dining")).toBe("dining");
    expect(savedCategory(null)).toBeNull();
    expect(savedCategory(undefined)).toBeNull();
    expect(categoryName(savedCategory("toString"))).toBe("Uncategorized");
  });
});
