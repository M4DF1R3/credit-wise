import type { AccountRow, BalanceEntry } from "@/lib/networth/accounts";
import { parseStatement } from "../registry";
import type { BankAdapter, SkippedRow, Transaction } from "../types";
import { tdAccount } from "./td";
import { wealthsimpleActivity, wealthsimpleStatement } from "./wealthsimple";

/**
 * Bank account (chequing, savings) exports. Adapters are the same
 * `defineCsvAdapter({...})` configs as credit cards, in their own list because
 * some banks use one layout for both. Add new banks here, header layouts first.
 */
export const accountAdapters: readonly BankAdapter[] = [wealthsimpleActivity, wealthsimpleStatement, tdAccount];

export const accountBankIds = [...new Set(accountAdapters.map((a) => a.id))];
export const accountBankNames = [...new Set(accountAdapters.map((a) => a.name))];

export type AccountParseResult =
  | {
      ok: true;
      bank: { id: string; name: string };
      /** Positive = money in. */
      rows: AccountRow[];
      skipped: SkippedRow[];
      closing: BalanceEntry | null;
    }
  | { ok: false; error: string };

const sameCents = (a: number, b: number) => Math.abs(a - b) < 0.005;

/**
 * The balance after the file's latest transaction, or null without a running
 * balance. Banks list rows oldest or newest first, and several can share a day,
 * so the order is the one in which the balances add up; if neither does, null.
 */
export function closingBalance(rows: readonly Transaction[]): BalanceEntry | null {
  if (rows.length === 0 || rows.some((r) => r.balance === undefined)) return null;
  const addsUp = (list: readonly Transaction[]) =>
    list.every((r, i) => i === 0 || (r.date >= list[i - 1].date && sameCents(list[i - 1].balance! - r.amount, r.balance!)));
  const newestFirst = [...rows].reverse();
  const last = addsUp(rows) ? rows[rows.length - 1] : addsUp(newestFirst) ? rows[0] : null;
  return last ? { date: last.date, balance: last.balance! } : null;
}

/** Parse a bank account export. Adapters use the card convention (positive = money out); it's flipped here. */
export function parseAccountStatement(text: string): AccountParseResult {
  const result = parseStatement(text, accountAdapters);
  if (!result.ok) return result;
  const { transactions, bank, skipped } = result;
  if (new Set(transactions.map((t) => t.account)).size > 1) {
    return { ok: false, error: "This file holds more than one account. Export one account at a time." };
  }
  return {
    ok: true,
    bank,
    skipped,
    closing: closingBalance(transactions),
    rows: transactions.map((t) => ({ date: t.date, amount: t.amount === 0 ? 0 : -t.amount, description: t.description })),
  };
}
