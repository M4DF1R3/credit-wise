import { defineCsvAdapter } from "./generic";

/**
 * Canadian Tire Financial Services (Triangle Mastercard) export. A few
 * summary lines sit above the real header:
 *
 *   MY ACCOUNT TRANSACTIONS
 *   Start Date,End Date,Current Balance,Available Credit
 *   2026-01-31,2026-01-31,15.73,7500
 *   REF,TRANSACTION DATE,POSTED DATE,TYPE,DESCRIPTION,Category,AMOUNT
 *   #000…,2026-01-03,2026-01-04,PURCHASE,SAMPLE STORE #001,Home stores,3.14
 *
 * Purchases are positive. To be safe against either sign convention for
 * payments and refunds, any row whose TYPE says payment/credit/refund/return
 * is forced negative.
 */
const CREDIT_TYPE = /payment|credit|refund|return|paiement|remboursement/i;

export const ctfs = defineCsvAdapter({
  id: "ctfs",
  name: "Canadian Tire Triangle",
  layout: { type: "header", required: ["REF", "Transaction Date", "Type", "Description", "Amount"] },
  date: "Transaction Date",
  dateOrder: "YMD",
  description: "Description",
  amount: { kind: "signed", column: "Amount", spendIs: "positive" },
  adjustAmount: (amount, get) => (CREDIT_TYPE.test(get("Type")) ? -Math.abs(amount) : amount),
});
