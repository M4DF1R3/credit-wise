import { monthOf } from "./dashboard";

/** When there's anything to show, for one card or for all of them. */
export type Periods = {
  /** The latest transaction date (yyyy-mm-dd), or null when there are none. */
  latest: string | null;
  /** Months ("yyyy-mm") with a transaction, newest first. */
  months: string[];
};

const NONE: Periods = { latest: null, months: [] };

/** Which months have transactions, overall and per card. Pure. */
export function groupPeriods(rows: readonly { date: string; cardId: string }[]) {
  const groups = new Map<string | null, { latest: string; months: Set<string> }>();
  for (const { date, cardId } of rows) {
    for (const key of [null, cardId]) {
      const g = groups.get(key);
      if (!g) groups.set(key, { latest: date, months: new Set([monthOf(date)]) });
      else {
        if (date > g.latest) g.latest = date;
        g.months.add(monthOf(date));
      }
    }
  }
  const periods = new Map<string | null, Periods>(
    [...groups].map(([key, g]) => [key, { latest: g.latest, months: [...g.months].sort().reverse() }]),
  );
  /** `null` means all cards. */
  return (cardId: string | null): Periods => periods.get(cardId) ?? NONE;
}
