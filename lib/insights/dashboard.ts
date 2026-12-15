/**
 * Dashboard numbers from a user's saved transactions. Pure functions: the page
 * loads and decrypts rows server-side, then hands them here.
 *
 * "Spend" is what left the user's pocket at merchants and the bank: purchases,
 * fees and interest, minus refunds. Card payments and cash back are not spend.
 */

import { categoryName } from "@/lib/categorize/categories";
import { merchantKey } from "@/lib/categorize/merchant";

export type InsightRow = {
  date: string; // yyyy-mm-dd
  amount: number; // positive = spend, negative = payment/refund
  kind: string;
  categoryId: string | null;
  /** Keyed hash of the merchant name; groups visits without plaintext. */
  merchantHash: string | null;
  description: string;
};

export type MonthTotal = { month: string; spend: number };
export type CategoryTotal = { id: string; name: string; spend: number };
export type MerchantTotal = { name: string; categoryId: string | null; visits: number; spend: number };
export type RecurringCharge = {
  name: string;
  amount: number;
  lastDate: string;
  nextDate: string;
  /** First seen within the last two months. */
  isNew: boolean;
  /** The latest charge is higher than the one before, by this much (0 when not). */
  priceIncrease: number;
};

export type Dashboard = {
  month: string;
  spend: number;
  previousSpend: number;
  dailyAverage: number;
  daysCounted: number;
  creditsTotal: number;
  refundCount: number;
  rewardCount: number;
  months: MonthTotal[];
  average12: number;
  categories: CategoryTotal[];
  merchants: MerchantTotal[];
  recurring: RecurringCharge[];
  recurringMonthly: number;
};

const SPEND_KINDS = new Set(["purchase", "refund", "fee", "interest"]);

export function isSpend(kind: string): boolean {
  return SPEND_KINDS.has(kind);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** "2026-11" from "2026-11-27". */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** Shift a "yyyy-mm" month by n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function isMonth(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  return year >= 2000 && year <= 2100;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** A readable merchant name from the bank's text: "TIM HORTONS #22 TORONTO ON" → "Tim Hortons Toronto". */
export function merchantName(description: string): string {
  const key = merchantKey(description) || description.trim().toUpperCase();
  return key
    .toLowerCase()
    .split(" ")
    .map((w) => (w.length <= 2 && w !== "of" ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

function groupKey(row: InsightRow): string {
  return row.merchantHash ?? `text:${merchantKey(row.description)}`;
}

/** Monthly bills land on the same day each month: Jan 31 → Feb 28. */
function sameDayNextMonth(date: string): string {
  const next = addMonths(monthOf(date), 1);
  const day = Math.min(Number(date.slice(8, 10)), daysInMonth(next));
  return `${next}-${String(day).padStart(2, "0")}`;
}

/**
 * Charges that come back about once a month for about the same amount: at least
 * two charges 26–35 days apart within 15% of each other, the latest within 45
 * days of `today` (older ones were probably cancelled).
 */
export function findRecurring(rows: readonly InsightRow[], today: string): RecurringCharge[] {
  const groups = new Map<string, InsightRow[]>();
  for (const r of rows) {
    if (r.kind !== "purchase" || r.amount <= 0) continue;
    const k = groupKey(r);
    if (k === "text:") continue;
    const list = groups.get(k);
    if (list) list.push(r);
    else groups.set(k, [r]);
  }

  const found: RecurringCharge[] = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.date.localeCompare(b.date));
    const last = list[list.length - 1];
    if (daysBetween(last.date, today) > 45) continue;

    // Walk back from the latest charge while the chain stays monthly and similar in price.
    const chain = [last];
    for (let i = list.length - 2; i >= 0; i--) {
      const gap = daysBetween(list[i].date, chain[chain.length - 1].date);
      if (gap < 26) continue; // a second visit in the same month: not part of the chain
      if (gap > 35) break;
      if (Math.abs(list[i].amount - last.amount) > 0.15 * last.amount) break;
      chain.push(list[i]);
    }
    if (chain.length < 2) continue;

    const previous = chain[1];
    found.push({
      name: merchantName(last.description),
      amount: last.amount,
      lastDate: last.date,
      nextDate: sameDayNextMonth(last.date),
      isNew: daysBetween(chain[chain.length - 1].date, today) <= 62 && chain.length <= 2,
      priceIncrease: round2(Math.max(0, last.amount - previous.amount)),
    });
  }
  return found.sort((a, b) => b.amount - a.amount);
}

/**
 * Everything the dashboard shows for `month`. `rows` should cover at least the
 * 12 months ending with `month` (for the chart and recurring charges).
 * `today` caps the daily average for a month still in progress.
 */
export function buildDashboard(rows: readonly InsightRow[], month: string, today: string): Dashboard {
  const inMonth = rows.filter((r) => monthOf(r.date) === month);
  const spendOf = (list: readonly InsightRow[]) => round2(list.reduce((s, r) => (isSpend(r.kind) ? s + r.amount : s), 0));

  const byMonth = new Map<string, number>();
  for (const r of rows) {
    if (isSpend(r.kind)) byMonth.set(monthOf(r.date), (byMonth.get(monthOf(r.date)) ?? 0) + r.amount);
  }
  const months: MonthTotal[] = [];
  for (let i = 11; i >= 0; i--) {
    const m = addMonths(month, -i);
    months.push({ month: m, spend: round2(byMonth.get(m) ?? 0) });
  }
  // Average over months that have any data, so a new user's empty months don't drag it down.
  const withData = months.filter((m) => byMonth.has(m.month));
  const average12 = withData.length ? round2(withData.reduce((s, m) => s + m.spend, 0) / withData.length) : 0;

  const spend = spendOf(inMonth);
  const days = monthOf(today) === month ? Number(today.slice(8, 10)) : daysInMonth(month);

  const credits = inMonth.filter((r) => r.kind === "refund" || r.kind === "reward");

  const byCategory = new Map<string, number>();
  for (const r of inMonth) {
    if (!isSpend(r.kind)) continue;
    const id = r.categoryId ?? (r.kind === "fee" || r.kind === "interest" ? "fees_interest" : "other");
    byCategory.set(id, (byCategory.get(id) ?? 0) + r.amount);
  }
  const categories = [...byCategory]
    .map(([id, total]) => ({ id, name: categoryName(id), spend: round2(total) }))
    .filter((c) => c.spend > 0)
    .sort((a, b) => b.spend - a.spend);

  const byMerchant = new Map<string, { rows: InsightRow[]; spend: number; visits: number }>();
  for (const r of inMonth) {
    if (r.kind !== "purchase" && r.kind !== "refund") continue;
    const k = groupKey(r);
    const g = byMerchant.get(k) ?? { rows: [], spend: 0, visits: 0 };
    g.rows.push(r);
    g.spend += r.amount;
    if (r.kind === "purchase") g.visits += 1;
    byMerchant.set(k, g);
  }
  const merchants = [...byMerchant.values()]
    .filter((g) => g.spend > 0)
    .map((g) => {
      const latest = g.rows.reduce((a, b) => (b.date > a.date && b.kind === "purchase" ? b : a));
      return { name: merchantName(latest.description), categoryId: latest.categoryId, visits: g.visits, spend: round2(g.spend) };
    })
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 6);

  // Recurring charges as of the end of the month shown (or today, if sooner).
  const endOfMonth = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  const asOf = today < endOfMonth ? today : endOfMonth;
  const recurring = findRecurring(rows.filter((r) => r.date <= asOf), asOf);

  return {
    month,
    spend,
    previousSpend: round2(byMonth.get(addMonths(month, -1)) ?? 0),
    dailyAverage: days > 0 ? round2(spend / days) : 0,
    daysCounted: days,
    creditsTotal: round2(-credits.reduce((s, r) => s + r.amount, 0)),
    refundCount: credits.filter((r) => r.kind === "refund").length,
    rewardCount: credits.filter((r) => r.kind === "reward").length,
    months,
    average12,
    categories,
    merchants,
    recurring,
    recurringMonthly: round2(recurring.reduce((s, r) => s + r.amount, 0)),
  };
}

/** The month to open on: the latest month with any transaction, else today's. */
export function defaultMonth(rows: readonly { date: string }[], today: string): string {
  let latest = "";
  for (const r of rows) if (r.date > latest) latest = r.date;
  return latest ? monthOf(latest) : monthOf(today);
}
