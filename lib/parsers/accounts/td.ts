import { defineCsvAdapter, looksLike } from "../generic";
import type { DateOrder } from "../normalize";

/**
 * TD chequing and savings export. No header row:
 *
 *   "2026-02-03","FAKE RENT CO","1300.00",,"1725.45"
 *   "2026-02-27","SAMPLE PAYROLL PAY",,"2100.00","3825.45"
 *
 * Columns: date, description, money out, money in, running balance. The same
 * columns as a TD credit card, which is why bank accounts have their own
 * registry. Bank accounts export yyyy-mm-dd dates; TD's card files use
 * mm/dd/yyyy, so both are read in case an account export does too.
 */
const tdAccount = (dateOrder: DateOrder) =>
  defineCsvAdapter({
    id: "td",
    name: "TD",
    layout: {
      type: "headerless",
      matches: (c) =>
        c.length === 5 && looksLike.date(c[0], dateOrder) && looksLike.oneAmount(c[2], c[3]) && looksLike.amount(c[4]),
    },
    date: 0,
    dateOrder,
    description: 1,
    amount: { kind: "debitCredit", debit: 2, credit: 3 },
    balance: 4,
  });

export const tdAccountIsoDates = tdAccount("YMD");
export const tdAccountUsDates = tdAccount("MDY");
