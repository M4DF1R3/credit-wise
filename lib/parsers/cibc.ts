import { defineCsvAdapter, looksLike } from "./generic";

/**
 * CIBC credit card export. No header row:
 *
 *   2026-01-03,"SAMPLE COFFEE CO TORONTO, ON",4.75,,4500********0001
 *   2026-01-05,PAYMENT THANK YOU/PAIEMEN T MERCI,,100.00,4500********0001
 *
 * Columns: date (yyyy-mm-dd), description, debit (purchase), credit
 * (payment/refund), masked card number.
 */
export const cibc = defineCsvAdapter({
  id: "cibc",
  name: "CIBC",
  layout: {
    type: "headerless",
    matches: (c) =>
      c.length >= 4 &&
      c.length <= 5 &&
      looksLike.date(c[0], "YMD") &&
      looksLike.oneAmount(c[2], c[3]) &&
      (c.length === 4 || looksLike.blank(c[4]) || /^\d{4}\*+\d{4}$/.test(c[4].trim())),
  },
  date: 0,
  dateOrder: "YMD",
  description: 1,
  amount: { kind: "debitCredit", debit: 2, credit: 3 },
  card: 4,
});
