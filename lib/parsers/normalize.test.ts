import { describe, expect, it } from "vitest";
import { cleanDescription, parseAmount, parseDate } from "./normalize";

describe("parseDate", () => {
  it.each([
    ["1/3/2026", "MDY", "2026-01-03"],
    ["12/31/2025", "MDY", "2025-12-31"],
    ["03/01/2026", "DMY", "2026-01-03"],
    ["2026-01-03", "YMD", "2026-01-03"],
    ["1/3/26", "MDY", "2026-01-03"],
    ["2/29/2024", "MDY", "2024-02-29"],
  ] as const)("%s (%s) → %s", (input, order, expected) => {
    expect(parseDate(input, order)).toBe(expected);
  });

  it.each(["", "13/1/2026", "2/30/2026", "2/29/2025", "1/3", "Jan 3 2026", "1/3/202"])("rejects %j", (input) => {
    expect(parseDate(input, "MDY")).toBeNull();
  });
});

describe("parseAmount", () => {
  it.each([
    ["12.34", 12.34],
    ["-12.34", -12.34],
    ["$1,234.56", 1234.56],
    ["-1,249.00", -1249],
    ["(45.00)", -45],
    ["45.00-", -45],
    ["+3", 3],
    ["1 234,56 $", 1234.56],
    ["12,5", 12.5],
    ["1,234", 1234],
    ["0.10", 0.1],
  ] as const)("%j → %d", (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(["", "  ", "abc", "1.2.3", "--5"])("rejects %j", (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe("cleanDescription", () => {
  it("collapses whitespace", () => {
    expect(cleanDescription("  SAMPLE   COFFEE\tCO  ")).toBe("SAMPLE COFFEE CO");
  });
});
