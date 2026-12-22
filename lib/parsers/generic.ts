import { normalizeHeader } from "./csv";
import { cleanDescription, parseAmount, parseDate, type DateOrder } from "./normalize";
import type { BankAdapter, CsvRecord, ParseContext, Transaction } from "./types";

/**
 * A config-driven adapter. Most bank exports differ only in which columns hold
 * the date, description and amount, the date order and the sign convention,
 * so a bank adapter is usually just a `defineCsvAdapter({...})` call.
 *
 * Columns are named by header text (matched case- and space-insensitively) or,
 * for headerless files, by 0-based index.
 */
export type Column = string | number;

/** Reads one cell of the current row by column name or index. Returns "" when absent. */
export type CellGetter = (col: Column) => string;

export type AmountSpec =
  /** One signed column. `spendIs` says which sign the bank uses for purchases. */
  | { kind: "signed"; column: Column; fallback?: Column; spendIs: "positive" | "negative" }
  /** Separate debit (purchase) and credit (payment/refund) columns; usually one is blank. */
  | { kind: "debitCredit"; debit: Column; credit: Column };

export type Layout =
  /** File has a header row containing at least these column names. */
  | { type: "header"; required: string[] }
  /** File has no header row; `matches` recognizes a data row by its shape. */
  | { type: "headerless"; matches: (cells: string[]) => boolean };

export type CsvAdapterSpec = {
  id: string;
  name: string;
  layout: Layout;
  /** One column, or several tried in order until one is non-empty. */
  date: Column | Column[];
  dateOrder: DateOrder;
  /** One column, or several tried in order until one is non-empty. */
  description: Column | Column[];
  amount: AmountSpec;
  /** Column holding a (masked) card number; its last 4 digits become cardLast4. */
  card?: Column;
  /** Column holding the running balance after each row (bank account exports). */
  balance?: Column;
  /** Column that tells accounts apart when one file can hold several (bank account exports). */
  account?: Column;
  /** Return a reason to skip the row (e.g. a chequing row in a mixed export), or null to keep it. */
  skipRow?: (get: CellGetter) => string | null;
  /** Final say on the normalized amount (positive = spend), e.g. to fix sign by a "type" column. */
  adjustAmount?: (amount: number, get: CellGetter) => number;
};

function makeGetter(row: CsvRecord, keyByName: Map<string, string>): CellGetter {
  return (col) => {
    if (typeof col === "number") return row[String(col)] ?? "";
    const key = keyByName.get(normalizeHeader(col));
    return key === undefined ? "" : (row[key] ?? "");
  };
}

function readAmount(spec: AmountSpec, get: CellGetter): number | null {
  if (spec.kind === "signed") {
    const raw = parseAmount(get(spec.column)) ?? (spec.fallback !== undefined ? parseAmount(get(spec.fallback)) : null);
    if (raw === null) return null;
    return spec.spendIs === "positive" ? raw : -raw;
  }
  const debit = parseAmount(get(spec.debit));
  const credit = parseAmount(get(spec.credit));
  if (debit === null && credit === null) return null;
  // A credit is always money back, whatever sign the bank wrote. A negative
  // debit is a reversal, so it keeps its sign.
  return (debit ?? 0) - Math.abs(credit ?? 0);
}

function last4(value: string): string | undefined {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : undefined;
}

/** Fraction of sample rows a headerless matcher must accept (junk footers are allowed). */
const HEADERLESS_SAMPLE_MATCH = 0.5;

export function defineCsvAdapter(spec: CsvAdapterSpec): BankAdapter {
  const { layout } = spec;
  const descriptionCols = Array.isArray(spec.description) ? spec.description : [spec.description];
  const dateCols = Array.isArray(spec.date) ? spec.date : [spec.date];

  return {
    id: spec.id,
    name: spec.name,
    headerless: layout.type === "headerless",

    detect(headers, sampleRows) {
      if (layout.type === "header") {
        const set = new Set(headers.map(normalizeHeader));
        return layout.required.every((h) => set.has(normalizeHeader(h)));
      }
      if (!layout.matches(headers)) return false;
      if (sampleRows.length === 0) return true;
      const ok = sampleRows.filter((r) => layout.matches(r)).length;
      return ok / sampleRows.length >= HEADERLESS_SAMPLE_MATCH;
    },

    parse(rows, ctx?: ParseContext) {
      const out: Transaction[] = [];
      // Records share their keys, so map normalized header → original key once.
      const keyByName = new Map<string, string>();
      if (rows.length > 0) for (const k of Object.keys(rows[0])) keyByName.set(normalizeHeader(k), k);

      for (const row of rows) {
        const get = makeGetter(row, keyByName);

        const skipReason = spec.skipRow?.(get);
        if (skipReason) {
          ctx?.skip(row, skipReason);
          continue;
        }

        const date = parseDate(dateCols.map(get).find((v) => v.trim() !== "") ?? "", spec.dateOrder);
        if (!date) {
          ctx?.skip(row, "Unreadable date");
          continue;
        }

        let amount = readAmount(spec.amount, get);
        if (amount === null) {
          ctx?.skip(row, "Missing amount");
          continue;
        }
        if (spec.adjustAmount) amount = spec.adjustAmount(amount, get);
        if (amount === 0) amount = 0; // no -0

        let description = "";
        for (const col of descriptionCols) {
          description = cleanDescription(get(col)).replace(/^-+$/, ""); // a lone dash means empty
          if (description) break;
        }
        if (!description) {
          ctx?.skip(row, "Missing description");
          continue;
        }

        const tx: Transaction = { date, amount, description, bank: spec.name };
        const card = spec.card !== undefined ? last4(get(spec.card)) : undefined;
        if (card) tx.cardLast4 = card;
        const balance = spec.balance !== undefined ? parseAmount(get(spec.balance)) : null;
        if (balance !== null) tx.balance = balance;
        const account = spec.account !== undefined ? get(spec.account).trim() : "";
        if (account) tx.account = account;
        out.push(tx);
      }
      return out;
    },
  };
}

/** Helpers for headerless row matchers. */
export const looksLike = {
  date: (value: string | undefined, order: DateOrder) => value !== undefined && parseDate(value, order) !== null,
  amount: (value: string | undefined) => value !== undefined && parseAmount(value) !== null,
  blank: (value: string | undefined) => value === undefined || value.trim() === "",
  /** Exactly one of two cells holds an amount and the other is blank. */
  oneAmount: (a: string | undefined, b: string | undefined) =>
    (looksLike.amount(a) && looksLike.blank(b)) || (looksLike.blank(a) && looksLike.amount(b)),
};
