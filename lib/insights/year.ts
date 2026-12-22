/**
 * Yearly view numbers from a user's saved transactions. Pure functions, like
 * `dashboard.ts`: the page loads and decrypts rows server-side, then hands them here.
 *
 * Comparisons with the year before use the same dates: when the year shown is
 * still in progress (data through Dec 15, say), last year is counted from
 * January 1 to December 15 too, so a part year isn't set against a whole one.
 */

import { categoryName } from "@/lib/categorize/categories";
import { addMonths, daysInMonth, findRecurring, isSpend, merchantName, monthOf, type InsightRow } from "./dashboard";

export type YearRow = InsightRow & { cardId?: string };

export type YearMonth = {
  month: string;
  spend: number;
  /** The same month a year earlier, the whole month. */
  previous: number;
  /** The month is cut short by `asOf` (the year is still in progress). */
  partial: boolean;
};
export type YearCategory = { id: string; name: string; spend: number; previous: number };
export type YearMerchant = { name: string; categoryId: string | null; visits: number; spend: number };
export type YearCard = { cardId: string; spend: number };

export type YearSummary = {
  year: number;
  /** The last date counted: December 31, or the latest transaction in a year still in progress. */
  asOf: string;
  spend: number;
  /** Last year's spend over the same dates (January 1 to asOf's month and day). */
  previousSpend: number;
  /** Whether there are any transactions in the year before, to compare with. */
  hasPrevious: boolean;
  months: YearMonth[];
  /** Spend divided by the months that have any transactions. */
  monthlyAverage: number;
  previousMonthlyAverage: number;
  biggestMonth: { month: string; spend: number; topCategory: { name: string; spend: number } | null } | null;
  categories: YearCategory[];
  merchants: YearMerchant[];
  cards: YearCard[];
  /** How spend adds up: purchases + fees + interest − refunds. Cash back and payments are shown but not counted. */
  breakdown: {
    purchases: number;
    purchaseCount: number;
    refunds: number;
    refundCount: number;
    fees: number;
    interest: number;
    cashBack: number;
    payments: number;
  };
  /** Purchases in the Subscriptions category this year. */
  subscriptionsSpend: number;
  /** Recurring charges as of `asOf`, as the monthly dashboard finds them. */
  recurringCount: number;
  recurringMonthly: number;
};

/** Rounded to cents. The "+ 0" turns -0 into 0, which would show as "-$0.00". */
const round2 = (n: number) => Math.round(n * 100) / 100 + 0;
const MERCHANTS_SHOWN = 8;

export function isYear(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}$/.test(value)) return false;
  const year = Number(value);
  return year >= 2000 && year <= 2100;
}

/** The last day the yearly view counts: December 31, or `latest` if it falls inside `year`. */
export function yearAsOf(year: number, latest: string): string {
  const end = `${year}-12-31`;
  return latest.startsWith(`${year}-`) && latest < end ? latest : end;
}

function categoryOf(r: InsightRow): string {
  return r.categoryId ?? (r.kind === "fee" || r.kind === "interest" ? "fees_interest" : "other");
}

function groupKey(r: InsightRow): string {
  return r.merchantHash ?? `text:${merchantName(r.description)}`;
}

/**
 * Everything the yearly view shows for `year`. `rows` should cover January 1
 * of the year before through `asOf`; rows outside that are ignored.
 */
export function buildYear(rows: readonly YearRow[], year: number, asOf: string): YearSummary {
  const start = `${year}-01-01`;
  const prevStart = `${year - 1}-01-01`;
  const prevEnd = `${year - 1}-12-31`;
  const prevAsOf = `${year - 1}${asOf.slice(4)}`; // Feb 29 compares with Feb 28 by string order

  const inYear = rows.filter((r) => r.date >= start && r.date <= asOf);
  const inPrev = rows.filter((r) => r.date >= prevStart && r.date <= prevEnd);
  const prevSameDates = inPrev.filter((r) => r.date <= prevAsOf);
  const spendOf = (list: readonly InsightRow[]) => round2(list.reduce((s, r) => (isSpend(r.kind) ? s + r.amount : s), 0));

  const byMonth = new Map<string, number>();
  for (const r of [...inYear, ...inPrev]) {
    if (!isSpend(r.kind)) continue;
    byMonth.set(monthOf(r.date), (byMonth.get(monthOf(r.date)) ?? 0) + r.amount);
  }
  const asOfMonth = monthOf(asOf);
  const months: YearMonth[] = [];
  for (let i = 0; i < 12; i++) {
    const m = addMonths(`${year}-01`, i);
    months.push({
      month: m,
      spend: round2(byMonth.get(m) ?? 0),
      previous: round2(byMonth.get(addMonths(m, -12)) ?? 0),
      partial: m === asOfMonth && Number(asOf.slice(8, 10)) < daysInMonth(m),
    });
  }

  const monthsWithData = (list: readonly InsightRow[]) => new Set(list.map((r) => monthOf(r.date))).size;
  const spend = spendOf(inYear);
  const previousFull = spendOf(inPrev);
  const thisMonths = monthsWithData(inYear);
  const prevMonths = monthsWithData(inPrev);

  // Categories: this year against the same dates last year.
  const cat = new Map<string, { spend: number; previous: number }>();
  const addCat = (r: InsightRow, field: "spend" | "previous") => {
    if (!isSpend(r.kind)) return;
    const id = categoryOf(r);
    const c = cat.get(id) ?? { spend: 0, previous: 0 };
    c[field] += r.amount;
    cat.set(id, c);
  };
  inYear.forEach((r) => addCat(r, "spend"));
  prevSameDates.forEach((r) => addCat(r, "previous"));
  const categories = [...cat]
    .map(([id, c]) => ({ id, name: categoryName(id), spend: round2(c.spend), previous: round2(c.previous) }))
    .filter((c) => c.spend > 0 || c.previous > 0)
    .sort((a, b) => b.spend - a.spend || b.previous - a.previous);

  // Biggest month, with what drove it.
  let biggestMonth: YearSummary["biggestMonth"] = null;
  for (const m of months) {
    if (m.spend > 0 && (!biggestMonth || m.spend > biggestMonth.spend)) biggestMonth = { month: m.month, spend: m.spend, topCategory: null };
  }
  if (biggestMonth) {
    const inBig = new Map<string, number>();
    for (const r of inYear) {
      if (monthOf(r.date) === biggestMonth.month && isSpend(r.kind)) inBig.set(categoryOf(r), (inBig.get(categoryOf(r)) ?? 0) + r.amount);
    }
    const top = [...inBig].sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] > 0) biggestMonth.topCategory = { name: categoryName(top[0]), spend: round2(top[1]) };
  }

  // Merchants: purchases count as visits, refunds come off the total.
  const byMerchant = new Map<string, { rows: InsightRow[]; spend: number; visits: number }>();
  for (const r of inYear) {
    if (r.kind !== "purchase" && r.kind !== "refund") continue;
    const k = groupKey(r);
    const g = byMerchant.get(k) ?? { rows: [], spend: 0, visits: 0 };
    g.rows.push(r);
    g.spend += r.amount;
    if (r.kind === "purchase") g.visits += 1;
    byMerchant.set(k, g);
  }
  const merchants = [...byMerchant.values()]
    .filter((g) => g.spend > 0 && g.visits > 0)
    .map((g) => {
      const latest = g.rows.filter((r) => r.kind === "purchase").reduce((a, b) => (b.date > a.date ? b : a));
      return { name: merchantName(latest.description), categoryId: latest.categoryId, visits: g.visits, spend: round2(g.spend) };
    })
    .sort((a, b) => b.spend - a.spend)
    .slice(0, MERCHANTS_SHOWN);

  const byCard = new Map<string, number>();
  for (const r of inYear) {
    if (r.cardId && isSpend(r.kind)) byCard.set(r.cardId, (byCard.get(r.cardId) ?? 0) + r.amount);
  }
  const cards = [...byCard]
    .map(([cardId, s]) => ({ cardId, spend: round2(s) }))
    .filter((c) => c.spend > 0)
    .sort((a, b) => b.spend - a.spend);

  const sum = (kind: string) => round2(inYear.reduce((s, r) => (r.kind === kind ? s + r.amount : s), 0));
  const count = (kind: string) => inYear.filter((r) => r.kind === kind).length;

  const recurring = findRecurring(
    rows.filter((r) => r.date <= asOf),
    asOf,
  );

  return {
    year,
    asOf,
    spend,
    previousSpend: spendOf(prevSameDates),
    hasPrevious: inPrev.length > 0,
    months,
    monthlyAverage: thisMonths ? round2(spend / thisMonths) : 0,
    previousMonthlyAverage: prevMonths ? round2(previousFull / prevMonths) : 0,
    biggestMonth,
    categories,
    merchants,
    cards,
    breakdown: {
      purchases: sum("purchase"),
      purchaseCount: count("purchase"),
      refunds: round2(-sum("refund")),
      refundCount: count("refund"),
      fees: sum("fee"),
      interest: sum("interest"),
      cashBack: round2(-sum("reward")),
      payments: round2(-sum("payment")),
    },
    subscriptionsSpend: round2(
      inYear.reduce((s, r) => (r.categoryId === "subscriptions" && (r.kind === "purchase" || r.kind === "refund") ? s + r.amount : s), 0),
    ),
    recurringCount: recurring.length,
    recurringMonthly: round2(recurring.reduce((s, r) => s + r.amount, 0)),
  };
}
