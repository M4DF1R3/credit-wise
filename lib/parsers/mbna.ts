import { defineCsvAdapter } from "./generic";

/**
 * MBNA Canada export:
 *
 *   Posted Date,Payee,Address,Amount
 *   01/03/2026,"SAMPLE STORE*AB12 TORONTO ON","TORONTO ",-12.04
 *
 * Dates are MM/DD/YYYY. Purchases are negative, refunds/payments positive.
 * No card number in the file.
 */
export const mbna = defineCsvAdapter({
  id: "mbna",
  name: "MBNA",
  layout: { type: "header", required: ["Posted Date", "Payee", "Amount"] },
  date: "Posted Date",
  dateOrder: "MDY",
  description: "Payee",
  amount: { kind: "signed", column: "Amount", spendIs: "negative" },
});
