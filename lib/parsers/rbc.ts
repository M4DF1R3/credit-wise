import { normalizeHeader } from "./csv";
import { cleanDescription, parseAmount, parseDate } from "./normalize";
import type { BankAdapter, CsvRecord, ParseContext, Transaction } from "./types";

/**
 * RBC Royal Bank online-banking export ("Download transactions" → CSV).
 *
 *   "Account Type","Account Number","Transaction Date","Cheque Number","Description 1","Description 2","CAD$","USD$"
 *   Visa,4510XXXXXXXX1234,3/14/2026,,"COFFEE SHOP #12 TORONTO ON",,-4.75,
 *
 * - Dates are M/D/YYYY.
 * - Amounts are from the account holder's point of view: purchases are
 *   negative, payments and refunds positive. We flip the sign so spend is
 *   positive, per our Transaction convention.
 * - Data rows carry a trailing comma (one more cell than the header).
 * - One file can hold several accounts. Only credit card rows are imported;
 *   chequing/savings rows are reported as skipped.
 */

const H = {
  accountType: "account type",
  accountNumber: "account number",
  date: "transaction date",
  desc1: "description 1",
  desc2: "description 2",
  cad: "cad$",
  usd: "usd$",
} as const;

const REQUIRED = [H.accountType, H.accountNumber, H.date, H.desc1, H.cad];

const CARD_ACCOUNT = /visa|master\s?card|amex|american express|credit/i;

/** Find the original header text for a normalized name, since records are keyed by original text. */
function field(row: CsvRecord, name: string): string {
  for (const key of Object.keys(row)) {
    if (normalizeHeader(key) === name) return row[key];
  }
  return "";
}

function last4(accountNumber: string): string | undefined {
  const digits = accountNumber.replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : undefined;
}

export const rbc: BankAdapter = {
  id: "rbc",
  name: "RBC Royal Bank",

  detect(headers) {
    const set = new Set(headers.map(normalizeHeader));
    return REQUIRED.every((h) => set.has(h));
  },

  parse(rows, ctx?: ParseContext) {
    const out: Transaction[] = [];
    for (const row of rows) {
      const accountType = field(row, H.accountType);
      if (!CARD_ACCOUNT.test(accountType)) {
        ctx?.skip(row, `Not a credit card account (${accountType || "unknown type"})`);
        continue;
      }

      const date = parseDate(field(row, H.date), "MDY");
      if (!date) {
        ctx?.skip(row, "Unreadable date");
        continue;
      }

      // A US-dollar card fills USD$ instead of CAD$. Amounts are kept in the
      // card's own currency; multi-currency support comes later.
      const raw = parseAmount(field(row, H.cad)) ?? parseAmount(field(row, H.usd));
      if (raw === null) {
        ctx?.skip(row, "Missing amount");
        continue;
      }

      const description = cleanDescription(field(row, H.desc1) || field(row, H.desc2));
      if (!description) {
        ctx?.skip(row, "Missing description");
        continue;
      }

      const tx: Transaction = {
        date,
        amount: raw === 0 ? 0 : -raw,
        description,
        bank: rbc.name,
      };
      const card = last4(field(row, H.accountNumber));
      if (card) tx.cardLast4 = card;
      out.push(tx);
    }
    return out;
  },
};
