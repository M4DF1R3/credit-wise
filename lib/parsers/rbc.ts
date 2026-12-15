import { defineCsvAdapter } from "./generic";

/**
 * RBC Royal Bank online-banking export ("Download transactions" → CSV).
 *
 *   "Account Type","Account Number","Transaction Date","Cheque Number","Description 1","Description 2","CAD$","USD$"
 *   Visa,4510XXXXXXXX1234,3/14/2026,,"COFFEE SHOP #12 TORONTO ON",,-4.75,
 *
 * - Dates are M/D/YYYY.
 * - Purchases are negative, payments and refunds positive.
 * - Data rows carry a trailing comma (one more cell than the header).
 * - One file can hold several accounts. Only credit card rows are imported;
 *   chequing/savings rows are reported as skipped.
 * - A US-dollar card fills USD$ instead of CAD$. Transactions have no
 *   currency yet, so those rows are skipped rather than counted as CAD.
 */
const CARD_ACCOUNT = /visa|master\s?card|amex|american express/i;

export const rbc = defineCsvAdapter({
  id: "rbc",
  name: "RBC Royal Bank",
  layout: {
    type: "header",
    required: ["Account Type", "Account Number", "Transaction Date", "Description 1", "CAD$"],
  },
  date: "Transaction Date",
  dateOrder: "MDY",
  description: ["Description 1", "Description 2"],
  amount: { kind: "signed", column: "CAD$", spendIs: "negative" },
  card: "Account Number",
  skipRow(get) {
    const type = get("Account Type");
    if (!CARD_ACCOUNT.test(type)) return `Not a credit card account (${type || "unknown type"})`;
    if (get("CAD$").trim() === "" && get("USD$").trim() !== "") return "US-dollar amount (not supported yet)";
    return null;
  },
});
