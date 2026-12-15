import { describe, expect, it } from "vitest";
import { addMonths, buildDashboard, defaultMonth, findRecurring, isMonth, merchantName, pickPeriod, type InsightRow } from "./dashboard";

function row(date: string, amount: number, description: string, extra: Partial<InsightRow> = {}): InsightRow {
  return { date, amount, description, kind: "purchase", categoryId: null, merchantHash: null, ...extra };
}

describe("month helpers", () => {
  it("shifts months across years", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-11", 2)).toBe("2027-01");
  });

  it("validates month params", () => {
    expect(isMonth("2026-11")).toBe(true);
    expect(isMonth("2026-13")).toBe(false);
    expect(isMonth("26-11")).toBe(false);
    expect(isMonth(undefined)).toBe(false);
  });

  it("opens on the latest month with data", () => {
    expect(defaultMonth([{ date: "2026-10-03" }, { date: "2026-11-28" }], "2026-12-15")).toBe("2026-11");
    expect(defaultMonth([], "2026-12-15")).toBe("2026-12");
  });
});

describe("merchantName", () => {
  it("drops store numbers and province, title-cases", () => {
    expect(merchantName("TIM HORTONS #2241 TORONTO ON")).toBe("Tim Hortons Toronto");
  });
});

describe("buildDashboard", () => {
  const rows: InsightRow[] = [
    row("2026-10-05", 100, "LOBLAWS 1012", { categoryId: "groceries", merchantHash: "lob" }),
    row("2026-11-02", 80, "LOBLAWS 1012", { categoryId: "groceries", merchantHash: "lob" }),
    row("2026-11-09", 40, "LOBLAWS 1012", { categoryId: "groceries", merchantHash: "lob" }),
    row("2026-11-10", 30, "UBER EATS", { categoryId: "dining", merchantHash: "uber" }),
    row("2026-11-12", -20, "LOBLAWS 1012 REFUND", { kind: "refund", categoryId: "groceries", merchantHash: "lob" }),
    row("2026-11-15", 3.5, "PURCHASE INTEREST", { kind: "interest" }),
    row("2026-11-20", -500, "PAYMENT THANK YOU", { kind: "payment" }),
    row("2026-11-21", -10, "CASH BACK", { kind: "reward" }),
  ];

  it("counts purchases, fees and interest minus refunds, but not payments or cash back", () => {
    const d = buildDashboard(rows, "2026-11", "2026-12-15");
    expect(d.spend).toBe(133.5);
    expect(d.previousSpend).toBe(100);
    expect(d.ytdSpend).toBe(233.5); // October + November
    expect(d.dailyAverage).toBe(4.45); // 133.5 / 30 days
  });

  it("uses days so far for the month in progress", () => {
    const d = buildDashboard(rows, "2026-11", "2026-11-15");
    expect(d.daysCounted).toBe(15);
  });

  it("builds 12 months ending with the selected one, averaging only months with data", () => {
    const d = buildDashboard(rows, "2026-11", "2026-12-15");
    expect(d.months).toHaveLength(12);
    expect(d.months[0].month).toBe("2025-12");
    expect(d.months[11]).toEqual({ month: "2026-11", spend: 133.5 });
    expect(d.average12).toBe(116.75);
  });

  it("totals categories net of refunds and files interest under fees", () => {
    const d = buildDashboard(rows, "2026-11", "2026-12-15");
    expect(d.categories).toEqual([
      { id: "groceries", name: "Groceries", spend: 100 },
      { id: "dining", name: "Restaurants & cafés", spend: 30 },
      { id: "fees_interest", name: "Fees & interest", spend: 3.5 },
    ]);
  });

  it("ranks merchants by net spend and counts purchase visits", () => {
    const d = buildDashboard(rows, "2026-11", "2026-12-15");
    expect(d.merchants[0]).toMatchObject({ name: "Loblaws", visits: 2, spend: 100 });
    expect(d.merchants[1]).toMatchObject({ name: "Uber Eats", visits: 1, spend: 30 });
  });
});

describe("findRecurring", () => {
  const sub = (date: string, amount: number, description = "NETFLIX.COM", hash = "nf") =>
    row(date, amount, description, { merchantHash: hash, categoryId: "subscriptions" });

  it("lists merchants in the Subscriptions category, from their latest charge", () => {
    const found = findRecurring([sub("2026-09-21", 16.99), sub("2026-10-21", 16.99), sub("2026-11-21", 18.99)], "2026-11-30");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ amount: 18.99, lastDate: "2026-11-21", nextDate: "2026-12-21", priceIncrease: 2 });
  });

  it("includes a subscription charged only once", () => {
    expect(findRecurring([sub("2026-11-09", 14.04, "XBOX GAME PASS", "xb")], "2026-11-30")).toHaveLength(1);
  });

  it("ignores other categories, however regular", () => {
    const rent = (date: string) => row(date, 1500, "PROPERTY CO", { merchantHash: "rent", categoryId: "utilities" });
    expect(findRecurring([rent("2026-10-01"), rent("2026-11-01")], "2026-11-30")).toEqual([]);
  });

  it("drops subscriptions not charged in the last 45 days", () => {
    expect(findRecurring([sub("2026-06-21", 16.99), sub("2026-07-21", 16.99)], "2026-11-30")).toEqual([]);
  });

  it("marks a newly started one as new only when there is older data", () => {
    const older = row("2026-05-01", 10, "LOBLAWS", { merchantHash: "lob", categoryId: "groceries" });
    const xbox = sub("2026-11-09", 14.04, "XBOX GAME PASS", "xb");
    expect(findRecurring([older, xbox], "2026-11-30")[0].isNew).toBe(true);
    expect(findRecurring([xbox], "2026-11-30")[0].isNew).toBe(false);
  });

  it("moves with the category: a refund or payment never counts", () => {
    const refund = row("2026-11-10", -9.99, "SPOTIFY", { merchantHash: "sp", categoryId: "subscriptions", kind: "refund" });
    expect(findRecurring([refund], "2026-11-30")).toEqual([]);
  });
});

describe("year-to-date spend", () => {
  it("starts on January 1 of the month shown, not 12 months back", () => {
    const rows: InsightRow[] = [
      row("2025-12-10", 500, "LAST YEAR"),
      row("2026-01-05", 100, "JAN"),
      row("2026-02-05", 50, "FEB"),
      row("2026-03-05", 999, "AFTER THE MONTH SHOWN"),
    ];
    expect(buildDashboard(rows, "2026-02", "2026-12-15").ytdSpend).toBe(150);
  });
});

describe("pickPeriod", () => {
  const months = ["2026-11", "2026-09", "2026-06"];
  it("keeps a period that has data", () => expect(pickPeriod("2026-09", months)).toBe("2026-09"));
  it("falls back to the closest earlier period with data", () => expect(pickPeriod("2026-10", months)).toBe("2026-09"));
  it("uses the oldest when the request is before all data", () => expect(pickPeriod("2025-01", months)).toBe("2026-06"));
  it("uses the newest when nothing is requested or the request is after all data", () => {
    expect(pickPeriod(undefined, months)).toBe("2026-11");
    expect(pickPeriod("2027-03", months)).toBe("2026-11");
  });
  it("returns null with no data", () => expect(pickPeriod("2026-11", [])).toBeNull());
  it("works for years too", () => expect(pickPeriod("2025", ["2026", "2024"])).toBe("2024"));
});
