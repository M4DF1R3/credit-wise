import { describe, expect, it } from "vitest";
import { groupPeriods } from "./periods";

describe("groupPeriods", () => {
  const periods = groupPeriods([
    { date: "2026-10-03", cardId: "a" },
    { date: "2026-12-20", cardId: "b" },
    { date: "2026-12-01", cardId: "b" },
    { date: "2026-11-28", cardId: "a" },
  ]);

  it("covers every card together under null", () => {
    expect(periods(null)).toEqual({ latest: "2026-12-20", months: ["2026-12", "2026-11", "2026-10"] });
  });

  it("keeps each card's own months and latest date", () => {
    expect(periods("a")).toEqual({ latest: "2026-11-28", months: ["2026-11", "2026-10"] });
    expect(periods("b")).toEqual({ latest: "2026-12-20", months: ["2026-12"] });
  });

  it("has nothing for a card without transactions", () => {
    expect(periods("c")).toEqual({ latest: null, months: [] });
    expect(groupPeriods([])(null)).toEqual({ latest: null, months: [] });
  });
});
