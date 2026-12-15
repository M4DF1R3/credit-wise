import { defineCsvAdapter, looksLike } from "./generic";

/**
 * TD credit card export. No header row:
 *
 *   01/03/2026,SAMPLE COFFEE CO,4.75,,104.75
 *   01/05/2026,PAYMENT - THANK YOU,,100.00,4.75
 *
 * Columns: date (MM/DD/YYYY), description, debit (purchase), credit
 * (payment/refund), running balance. No card number in the file.
 */
export const td = defineCsvAdapter({
  id: "td",
  name: "TD",
  layout: {
    type: "headerless",
    matches: (c) =>
      c.length === 5 && looksLike.date(c[0], "MDY") && looksLike.oneAmount(c[2], c[3]) && looksLike.amount(c[4]),
  },
  date: 0,
  dateOrder: "MDY",
  description: 1,
  amount: { kind: "debitCredit", debit: 2, credit: 3 },
});
