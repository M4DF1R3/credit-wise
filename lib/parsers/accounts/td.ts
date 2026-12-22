import { defineCsvAdapter } from "../generic";
import { td } from "../td";

/**
 * TD chequing and savings export: the same five headerless columns as a TD
 * credit card (date, description, money out, money in, running balance), which
 * is why bank accounts have their own registry.
 */
export const tdAccount = defineCsvAdapter({
  id: "td",
  name: "TD",
  layout: { type: "headerless", matches: (cells) => td.detect(cells, []) },
  date: 0,
  dateOrder: "MDY",
  description: 1,
  amount: { kind: "debitCredit", debit: 2, credit: 3 },
  balance: 4,
});
