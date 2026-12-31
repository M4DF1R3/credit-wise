import { kindInfo, type AccountGroup, type AccountKind, type BalanceEntry } from "./accounts";

/** Net worth numbers. Pure functions; rows are loaded in ./load.ts. */

export type AccountHistory = {
  id: string;
  name: string;
  kind: AccountKind;
  /** Saved balances, any order, at most one per day. */
  balances: readonly BalanceEntry[];
  /** Bank transactions, any order. Positive = money in. */
  transactions: readonly { date: string; amount: number }[];
};

const cents = (n: number) => Math.round(n * 100) / 100 || 0; // no -0

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** The latest saved balance on or before `day`. */
export function balanceEntryOn(balances: readonly BalanceEntry[], day: string): BalanceEntry | null {
  return balances.reduce<BalanceEntry | null>(
    (best, b) => (b.date <= day && (!best || b.date > best.date) ? b : best),
    null,
  );
}

/**
 * What the account holds at the end of `day` (for a debt, what's owed): the
 * latest saved balance plus the transactions after it. A balance already
 * includes its own day. null before the first balance: it isn't tracked yet.
 */
export function accountValue(account: Pick<AccountHistory, "balances" | "transactions">, day: string): number | null {
  const start = balanceEntryOn(account.balances, day);
  if (!start) return null;
  let value = start.balance;
  for (const t of account.transactions) if (t.date > start.date && t.date <= day) value += t.amount;
  return cents(value);
}

export type NetWorth = { total: number; groups: Record<AccountGroup, number> };

/** Assets minus debts. Debts are entered as the positive amount owed. */
export function netWorthOn(accounts: readonly AccountHistory[], day: string): NetWorth {
  const groups: Record<AccountGroup, number> = { cash: 0, investments: 0, assets: 0, debts: 0 };
  for (const a of accounts) {
    const { group } = kindInfo(a.kind);
    groups[group] = cents(groups[group] + (accountValue(a, day) ?? 0));
  }
  return { total: cents(groups.cash + groups.investments + groups.assets - groups.debts), groups };
}

/** The first day any account has a balance. */
export function firstDay(accounts: readonly AccountHistory[]): string | null {
  const days = accounts.flatMap((a) => a.balances.map((b) => b.date)).sort();
  return days[0] ?? null;
}

const MAX_MONTHS = 24;

/** Days to plot: every day for the first month, then weekly, then month ends (up to two years). Always ends today. */
export function chartDays(from: string, today: string): string[] {
  const span = daysBetween(from, today);
  if (span <= 0) return [today];
  if (span <= 31) return Array.from({ length: span + 1 }, (_, i) => addDays(from, i));
  if (span <= 182) {
    const weeks = Math.floor(span / 7);
    return Array.from({ length: weeks + 1 }, (_, i) => addDays(today, -7 * (weeks - i)));
  }
  const days = [today];
  let end = addDays(`${today.slice(0, 7)}-01`, -1);
  while (end >= from && days.length < MAX_MONTHS) {
    days.unshift(end);
    end = addDays(`${end.slice(0, 7)}-01`, -1);
  }
  return days;
}

export type NetWorthSummary = NetWorth & {
  /** Against 30 days ago, or the first day when there's less history. null on the first day. */
  change: { since: string; amount: number } | null;
  points: { date: string; total: number }[];
};

export function summarize(accounts: readonly AccountHistory[], today: string): NetWorthSummary | null {
  const first = firstDay(accounts);
  if (!first) return null;
  const now = netWorthOn(accounts, today);
  const monthAgo = addDays(today, -30);
  const since = monthAgo > first ? monthAgo : first;
  return {
    ...now,
    change: since < today ? { since, amount: cents(now.total - netWorthOn(accounts, since).total) } : null,
    points: chartDays(first, today).map((date) => ({ date, total: netWorthOn(accounts, date).total })),
  };
}
