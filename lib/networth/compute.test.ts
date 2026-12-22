import { describe, expect, it } from "vitest";
import { accountValue, addDays, chartDays, netWorthOn, summarize, type AccountHistory } from "./compute";

const account = (over: Partial<AccountHistory>): AccountHistory => ({
  id: "a",
  name: "Test",
  kind: "chequing",
  balances: [{ date: "2026-03-01", balance: 1000 }],
  transactions: [],
  ...over,
});

describe("accountValue", () => {
  const a = account({
    balances: [
      { date: "2026-03-20", balance: 5000 },
      { date: "2026-03-01", balance: 1000 },
    ],
    transactions: [
      { date: "2026-02-20", amount: -700 }, // before tracking
      { date: "2026-03-01", amount: -50 }, // already in that day's balance
      { date: "2026-03-05", amount: -500 }, // a card bill
      { date: "2026-03-06", amount: 0.1 },
      { date: "2026-03-06", amount: 0.2 },
      { date: "2026-03-21", amount: 25 },
    ],
  });

  it("isn't tracked before the first balance", () => {
    expect(accountValue(a, "2026-02-28")).toBeNull();
  });

  it("applies only transactions after the balance's own day", () => {
    expect(accountValue(a, "2026-03-01")).toBe(1000);
    expect(accountValue(a, "2026-03-05")).toBe(500);
    expect(accountValue(a, "2026-03-06")).toBe(500.3);
  });

  it("starts over from a newer balance", () => {
    expect(accountValue(a, "2026-03-20")).toBe(5000);
    expect(accountValue(a, "2026-03-21")).toBe(5025);
  });
});

describe("netWorthOn", () => {
  it("adds assets and subtracts debts", () => {
    const accounts = [
      account({}),
      account({ kind: "tfsa", balances: [{ date: "2026-03-02", balance: 8000 }] }),
      account({ kind: "other_asset", balances: [{ date: "2026-03-01", balance: 300 }] }),
      account({ kind: "debt", balances: [{ date: "2026-03-01", balance: 2500 }] }),
    ];
    expect(netWorthOn(accounts, "2026-03-01").total).toBe(-1200);
    expect(netWorthOn(accounts, "2026-03-02")).toEqual({
      total: 6800,
      groups: { cash: 1000, investments: 8000, assets: 300, debts: 2500 },
    });
  });
});

describe("chartDays", () => {
  it("is daily, then weekly, then monthly, always ending today", () => {
    expect(chartDays("2026-03-01", "2026-03-01")).toEqual(["2026-03-01"]);
    expect(chartDays("2026-03-01", "2026-03-04")).toEqual(["2026-03-01", "2026-03-02", "2026-03-03", "2026-03-04"]);
    const weekly = chartDays("2026-01-01", "2026-03-04");
    expect(weekly.at(-1)).toBe("2026-03-04");
    expect(weekly.at(-2)).toBe("2026-02-25");
    expect(weekly[0] >= "2026-01-01").toBe(true);
    expect(chartDays("2025-08-31", "2026-03-04")).toEqual([
      "2025-08-31", "2025-09-30", "2025-10-31", "2025-11-30", "2025-12-31", "2026-01-31", "2026-02-28", "2026-03-04",
    ]);
    expect(chartDays("2010-01-01", "2026-03-04")).toHaveLength(24);
  });
});

describe("summarize", () => {
  it("is null without accounts, and has no change on the first day", () => {
    expect(summarize([], "2026-03-01")).toBeNull();
    expect(summarize([account({})], "2026-03-01")?.change).toBeNull();
  });

  it("compares with 30 days ago, or the first day when that's later", () => {
    const a = account({ transactions: [{ date: "2026-03-10", amount: -200 }] });
    expect(summarize([a], "2026-03-15")?.change).toEqual({ since: "2026-03-01", amount: -200 });
    expect(summarize([a], "2026-05-01")?.change).toEqual({ since: addDays("2026-05-01", -30), amount: 0 });
  });
});
