import { adapters } from "@/lib/parsers/registry";
import { cleanDescription } from "@/lib/parsers/normalize";
import { isCategoryId, type CategoryId } from "@/lib/categorize/categories";

/**
 * Checks for a statement the browser asks the server to save. The browser
 * parsed the CSV; nothing it sends is trusted. Pure.
 */

export const MAX_ROWS = 5000;
export const MAX_DESCRIPTION = 300;
const MAX_AMOUNT = 1_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type IncomingTransaction = {
  date: string;
  amount: number;
  description: string;
  cardLast4?: string;
};

export type SaveRequest = {
  bankId: string;
  /** Card chosen for each group of rows, keyed by the file's last 4 ("" for rows without one). */
  cardByLast4: Record<string, string>;
  transactions: IncomingTransaction[];
};

export type ValidSaveRequest = {
  bankId: string;
  rows: (IncomingTransaction & { cardId: string })[];
  cardIds: string[];
};

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** A real calendar day from 2000 on, as yyyy-mm-dd. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return false;
  const year = d.getUTCFullYear();
  return year >= 2000 && year <= new Date().getUTCFullYear() + 1;
}

export function validateSaveRequest(
  input: unknown,
): { ok: true; value: ValidSaveRequest } | { ok: false; error: string } {
  const bad = (error: string) => ({ ok: false as const, error });
  if (typeof input !== "object" || input === null) return bad("Nothing to save.");
  const { bankId, cardByLast4, transactions } = input as Record<string, unknown>;

  if (typeof bankId !== "string" || !adapters.some((a) => a.id === bankId)) return bad("Unknown bank.");
  if (typeof cardByLast4 !== "object" || cardByLast4 === null) return bad("Choose a card for this statement.");
  if (!Array.isArray(transactions) || transactions.length === 0) return bad("Nothing to save.");
  if (transactions.length > MAX_ROWS) {
    return bad(`That's more than ${MAX_ROWS} transactions. Export a shorter date range and save it in parts.`);
  }

  const cards = cardByLast4 as Record<string, unknown>;
  const rows: ValidSaveRequest["rows"] = [];
  for (const raw of transactions) {
    if (typeof raw !== "object" || raw === null) return bad("A transaction is malformed.");
    const t = raw as Record<string, unknown>;
    if (!isIsoDate(t.date)) return bad("A transaction has an invalid date.");
    if (typeof t.amount !== "number" || !Number.isFinite(t.amount) || Math.abs(t.amount) > MAX_AMOUNT) {
      return bad("A transaction has an invalid amount.");
    }
    if (typeof t.description !== "string") return bad("A transaction has no description.");
    const description = cleanDescription(t.description).slice(0, MAX_DESCRIPTION);
    if (!description) return bad("A transaction has no description.");
    const last4 = t.cardLast4;
    if (last4 !== undefined && (typeof last4 !== "string" || !/^\d{4}$/.test(last4))) {
      return bad("A transaction has an invalid card number.");
    }
    const cardId = cards[last4 ?? ""];
    if (typeof cardId !== "string" || !UUID.test(cardId)) return bad("Choose a card for every group of transactions.");
    rows.push({
      date: t.date,
      amount: Math.round(t.amount * 100) / 100,
      description,
      ...(last4 ? { cardLast4: last4 } : {}),
      cardId,
    });
  }

  return { ok: true, value: { bankId, rows, cardIds: [...new Set(rows.map((r) => r.cardId))] } };
}

/**
 * For each row, how many identical rows (same date, amount and description)
 * came before it in this file: 0 for the first, 1 for the second, …
 *
 * It goes into the dedup hash, so two identical coffees on the same day are
 * two transactions, while re-uploading an overlapping statement still matches
 * both of them.
 */
export function occurrenceIndexes(keys: readonly string[]): number[] {
  const seen = new Map<string, number>();
  return keys.map((k) => {
    const n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    return n;
  });
}

/** Check a "change this transaction's category" request from the browser. */
export function validateCategoryChange(
  input: unknown,
): { ok: true; value: { transactionId: string; categoryId: CategoryId } } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null) return { ok: false, error: "Nothing to change." };
  const { transactionId, categoryId } = input as Record<string, unknown>;
  if (typeof transactionId !== "string" || !UUID.test(transactionId)) return { ok: false, error: "Unknown transaction." };
  if (!isCategoryId(categoryId)) return { ok: false, error: "Choose one of the categories." };
  return { ok: true, value: { transactionId, categoryId } };
}

export const MAX_NOTE = 500;

/**
 * A note the browser asks to save on a transaction. Trimmed, control
 * characters (other than newlines) removed; "" clears the note.
 */
export function validateNoteChange(
  input: unknown,
): { ok: true; value: { transactionId: string; note: string } } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null) return { ok: false, error: "Nothing to save." };
  const { transactionId, note } = input as Record<string, unknown>;
  if (typeof transactionId !== "string" || !UUID.test(transactionId)) return { ok: false, error: "Unknown transaction." };
  if (typeof note !== "string") return { ok: false, error: "Write a note, or leave it empty to remove it." };
  const clean = note.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim();
  if (clean.length > MAX_NOTE) return { ok: false, error: `Notes can be up to ${MAX_NOTE} characters.` };
  return { ok: true, value: { transactionId, note: clean } };
}

/** A transaction the browser asks to delete: just its id. */
export function validateTransactionId(input: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof input !== "object" || input === null) return { ok: false, error: "Unknown transaction." };
  const { transactionId } = input as Record<string, unknown>;
  if (typeof transactionId !== "string" || !UUID.test(transactionId)) return { ok: false, error: "Unknown transaction." };
  return { ok: true, value: transactionId };
}
