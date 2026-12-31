/**
 * What the dashboard shows for an address, and which years of transactions that
 * takes. Pure functions, used by the server for the first load and by the browser
 * for every switch after it, so the two always agree.
 */

import { addMonths, isMonth, pickPeriod } from "./dashboard";
import type { Periods } from "./periods";
import { isYear, yearAsOf } from "./year";

export type ViewParams = { view?: string | null; month?: string | null; year?: string | null; card?: string | null };

export type DashboardView = {
  /** Null for all cards together. */
  cardId: string | null;
} & (
  | { mode: "month"; /** Null when the card has no transactions. */ month: string | null }
  | { mode: "year"; year: string | null; /** The last day counted. */ asOf: string }
);

type PeriodsOf = (cardId: string | null) => Periods;

/** The years a card (or all of them) has transactions in, newest first. */
export function yearsWithData(periods: Periods): string[] {
  return [...new Set(periods.months.map((m) => m.slice(0, 4)))];
}

/**
 * The view for an address. A period with no transactions falls back to the
 * nearest one that has some, and an unknown card to all cards.
 */
export function resolveView(params: ViewParams, cardIds: readonly string[], periodsOf: PeriodsOf): DashboardView {
  const cardId = cardIds.find((id) => id === params.card) ?? null;
  const periods = periodsOf(cardId);
  if (params.view === "year") {
    const year = pickPeriod(isYear(params.year) ? params.year : undefined, yearsWithData(periods));
    return { mode: "year", cardId, year, asOf: year && periods.latest ? yearAsOf(Number(year), periods.latest) : "" };
  }
  return { mode: "month", cardId, month: pickPeriod(isMonth(params.month) ? params.month : undefined, periods.months) };
}

/** The first month of the 12 a month's dashboard covers. */
export function windowStart(month: string): string {
  return addMonths(month, -11);
}

/** The years a view is worked out from: its own and, usually, the one before. Newest first. */
export function yearsNeeded(view: DashboardView, available: readonly string[]): string[] {
  let first: string;
  let last: string;
  if (view.mode === "year") {
    if (!view.year) return [];
    last = view.year;
    first = String(Number(last) - 1);
  } else {
    if (!view.month) return [];
    last = view.month.slice(0, 4);
    first = windowStart(view.month).slice(0, 4);
  }
  return available.filter((y) => y >= first && y <= last);
}

/**
 * The years to load quietly once a view is up, so that the other months of its
 * year, its Month | Year switch and one step to the next or previous year need no
 * wait. Older years stay on the server until someone goes near them.
 */
export function yearsToPreload(view: DashboardView, available: readonly string[]): string[] {
  const period = view.mode === "year" ? view.year : view.month;
  if (!period) return [];
  const year = Number(period.slice(0, 4));
  const needed = yearsNeeded(view, available);
  return [year - 1, year - 2, year + 1].map(String).filter((y) => available.includes(y) && !needed.includes(y));
}
