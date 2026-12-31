import { describe, expect, it } from "vitest";
import { groupPeriods, monthEnds } from "./periods";
import { resolveView, yearsNeeded, yearsToPreload, yearsWithData } from "./view";

const rows = [
  { date: "2026-12-15", cardId: "a" },
  { date: "2026-12-03", cardId: "a" },
  { date: "2026-03-01", cardId: "a" },
  { date: "2025-06-10", cardId: "b" },
  { date: "2024-01-05", cardId: "a" },
  { date: "2022-02-02", cardId: "a" },
];
const periods = groupPeriods(rows);
const cards = ["a", "b", "empty"];
const available = yearsWithData(periods(null));

describe("monthEnds", () => {
  it("keeps the latest date per card and month, enough for the same periods", () => {
    const ends = monthEnds(rows);
    expect(ends).toHaveLength(5);
    expect(ends).toContainEqual({ date: "2026-12-15", cardId: "a" });
    for (const card of [null, ...cards]) expect(groupPeriods(ends)(card)).toEqual(periods(card));
  });
});

describe("resolveView", () => {
  it("opens on the latest month of all cards", () => {
    expect(resolveView({}, cards, periods)).toEqual({ mode: "month", cardId: null, month: "2026-12" });
  });
  it("falls back to the card's nearest earlier period, and to all cards for an unknown one", () => {
    expect(resolveView({ month: "2026-08", card: "b" }, cards, periods)).toEqual({ mode: "month", cardId: "b", month: "2025-06" });
    expect(resolveView({ month: "nope", card: "stranger" }, cards, periods)).toEqual({ mode: "month", cardId: null, month: "2026-12" });
  });
  it("counts a year in progress to its latest transaction and a past one to its end", () => {
    expect(resolveView({ view: "year" }, cards, periods)).toMatchObject({ mode: "year", year: "2026", asOf: "2026-12-15" });
    expect(resolveView({ view: "year", year: "2024" }, cards, periods)).toMatchObject({ year: "2024", asOf: "2024-12-31" });
  });
  it("has no period for a card without transactions", () => {
    expect(resolveView({ card: "empty" }, cards, periods)).toEqual({ mode: "month", cardId: "empty", month: null });
    expect(resolveView({ card: "empty", view: "year" }, cards, periods)).toMatchObject({ cardId: "empty", year: null });
  });
});

describe("years to load", () => {
  const month = (m: string) => ({ mode: "month" as const, cardId: null, month: m });
  const year = (y: string) => ({ mode: "year" as const, cardId: null, year: y, asOf: `${y}-12-31` });

  it("needs one year for December, two for other months and the yearly view", () => {
    expect(yearsNeeded(month("2026-12"), available)).toEqual(["2026"]);
    expect(yearsNeeded(month("2026-11"), available)).toEqual(["2026", "2025"]);
    expect(yearsNeeded(year("2026"), available)).toEqual(["2026", "2025"]);
  });
  it("skips years with no transactions", () => {
    expect(yearsNeeded(year("2024"), available)).toEqual(["2024"]);
    expect(yearsNeeded({ mode: "month", cardId: "empty", month: null }, available)).toEqual([]);
  });
  it("preloads only the neighbouring years, not the whole history", () => {
    expect(yearsToPreload(month("2026-12"), available)).toEqual(["2025", "2024"]);
    expect(yearsToPreload(year("2026"), available)).toEqual(["2024"]);
    expect(yearsToPreload(year("2024"), available)).toEqual(["2022", "2025"]);
  });
});
