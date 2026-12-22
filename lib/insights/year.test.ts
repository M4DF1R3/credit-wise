import { describe, expect, it } from "vitest";
import { buildYear, isYear, yearAsOf, type YearRow } from "./year";

function row(date: string, amount: number, description: string, extra: Partial<YearRow> = {}): YearRow {
  return { date, amount, description, kind: "purchase", categoryId: null, merchantHash: null, cardId: "td", ...extra };
}

describe("year helpers", () => {
  it("validates year params", () => {
    expect(isYear("2026")).toBe(true);
    expect(isYear("1999")).toBe(false);
    expect(isYear("26")).toBe(false);
    expect(isYear(undefined)).toBe(false);
  });

  it("counts a past year to December 31 and the latest year to its last transaction", () => {
    expect(yearAsOf(2025, "2026-12-15")).toBe("2025-12-31");
    expect(yearAsOf(2026, "2026-12-15")).toBe("2026-12-15");
    expect(yearAsOf(2026, "2026-12-31")).toBe("2026-12-31");
  });
});

describe("buildYear", () => {
  const rows: YearRow[] = [
    // 2025
    row("2025-03-10", 200, "LOBLAWS 1012", { categoryId: "groceries", merchantHash: "lob" }),
    row("2025-06-01", 500, "AIR CANADA", { categoryId: "travel", merchantHash: "ac" }),
    row("2025-12-20", 300, "AMAZON.CA", { categoryId: "shopping", merchantHash: "amz" }), // after Dec 15: not in same-dates
    // 2026
    row("2026-01-05", 100, "LOBLAWS 1012", { categoryId: "groceries", merchantHash: "lob" }),
    row("2026-01-20", 50, "LOBLAWS 1012", { categoryId: "groceries", merchantHash: "lob" }),
    row("2026-02-14", -20, "LOBLAWS 1012 REFUND", { kind: "refund", categoryId: "groceries", merchantHash: "lob" }),
    row("2026-06-03", 1084, "AIR CANADA", { categoryId: "travel", merchantHash: "ac", cardId: "cibc" }),
    row("2026-06-10", 40, "UBER EATS", { categoryId: "dining", merchantHash: "uber" }),
    row("2026-02-01", 120, "ANNUAL FEE", { kind: "fee" }),
    row("2026-11-12", 18.99, "NETFLIX.COM", { categoryId: "subscriptions", merchantHash: "nf" }),
    row("2026-12-12", 18.99, "NETFLIX.COM", { categoryId: "subscriptions", merchantHash: "nf" }),
    row("2026-11-30", -1500, "PAYMENT THANK YOU", { kind: "payment" }),
    row("2026-12-01", -25, "CASH BACK", { kind: "reward" }),
  ];
  const y = buildYear(rows, 2026, "2026-12-15");

  it("totals spend and compares with the same dates last year", () => {
    expect(y.spend).toBe(1411.98); // 100 + 50 − 20 + 1084 + 40 + 120 + 18.99 × 2
    expect(y.previousSpend).toBe(700); // Dec 20 2025 is past Dec 15
    expect(y.hasPrevious).toBe(true);
  });

  it("lays out twelve months with last year beside them", () => {
    expect(y.months).toHaveLength(12);
    expect(y.months[0]).toEqual({ month: "2026-01", spend: 150, previous: 0, partial: false });
    expect(y.months[5]).toMatchObject({ month: "2026-06", spend: 1124, previous: 500 });
    expect(y.months[11]).toMatchObject({ month: "2026-12", spend: 18.99, previous: 300, partial: true });
  });

  it("averages over months with data", () => {
    // Jan, Feb, Jun, Nov, Dec have transactions
    expect(y.monthlyAverage).toBe(282.4);
    expect(y.previousMonthlyAverage).toBe(333.33);
  });

  it("finds the biggest month and what drove it", () => {
    expect(y.biggestMonth).toEqual({ month: "2026-06", spend: 1124, topCategory: { name: "Travel", spend: 1084 } });
  });

  it("compares categories, with fees under Fees & interest", () => {
    expect(y.categories.map((c) => [c.id, c.spend, c.previous])).toEqual([
      ["travel", 1084, 500],
      ["groceries", 130, 200],
      ["fees_interest", 120, 0],
      ["dining", 40, 0],
      ["subscriptions", 37.98, 0],
    ]);
  });

  it("ranks merchants with refunds taken off", () => {
    expect(y.merchants[0]).toMatchObject({ name: "Air Canada", visits: 1, spend: 1084 });
    expect(y.merchants.find((m) => m.name.startsWith("Loblaws"))).toMatchObject({ visits: 2, spend: 130 });
  });

  it("splits spend by card", () => {
    expect(y.cards).toEqual([
      { cardId: "cibc", spend: 1084 },
      { cardId: "td", spend: 327.98 },
    ]);
  });

  it("shows how the total adds up, without payments or cash back", () => {
    expect(y.breakdown).toEqual({
      purchases: 1311.98,
      purchaseCount: 6,
      refunds: 20,
      refundCount: 1,
      fees: 120,
      interest: 0,
      cashBack: 25,
      payments: 1500,
    });
    const b = y.breakdown;
    expect(Math.round((b.purchases + b.fees + b.interest - b.refunds) * 100) / 100).toBe(y.spend);
  });

  it("sums subscriptions and finds the ones still running", () => {
    expect(y.subscriptionsSpend).toBe(37.98);
    expect(y.recurringCount).toBe(1);
    expect(y.recurringMonthly).toBe(18.99);
  });

  it("handles a year with nothing before it", () => {
    const first = buildYear([row("2026-03-01", 10, "X")], 2026, "2026-12-31");
    expect(first.hasPrevious).toBe(false);
    expect(first.previousSpend).toBe(0);
    expect(first.months.every((m) => !m.partial)).toBe(true);
  });

  it("gives plain zeros, not negative ones, when there are no refunds, payments or cash back", () => {
    const { breakdown } = buildYear([row("2026-03-01", 10, "X")], 2026, "2026-12-31");
    // toBe tells 0 from -0, which formats as "-$0.00".
    expect(breakdown.refunds).toBe(0);
    expect(breakdown.payments).toBe(0);
    expect(breakdown.cashBack).toBe(0);
  });
});
