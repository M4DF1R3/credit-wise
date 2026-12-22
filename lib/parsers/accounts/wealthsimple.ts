import { defineCsvAdapter } from "../generic";

/**
 * Wealthsimple chequing and savings export (Activity → Download activities):
 *
 *   transaction_date,transaction_time,account_number,account_name,account_type,transaction_type,
 *   transaction_sub_type,status,payee,payee_email,amount,currency,notes,tags
 *   2026-02-05,14:19:44,00000001,Chequing,Chequing,Deposit,Aft,Completed,SAMPLE EMPLOYER,,900.00,CAD,,
 *
 * Money in is positive. There's no running balance. Interest, transfers between
 * the user's own accounts and the like have no payee, so they're described by
 * their type. Payee emails, notes and tags are never read.
 */
export const wealthsimple = defineCsvAdapter({
  id: "wealthsimple",
  name: "Wealthsimple",
  layout: {
    type: "header",
    required: ["transaction_date", "account_number", "transaction_type", "status", "payee", "amount", "currency"],
  },
  date: "transaction_date",
  dateOrder: "YMD",
  description: ["payee", "transaction_type"],
  amount: { kind: "signed", column: "amount", spendIs: "negative" },
  account: "account_number",
  skipRow(get) {
    const status = get("status").trim();
    if (!/^completed$/i.test(status)) return `Not completed (${status || "no status"})`;
    const currency = get("currency").trim().toUpperCase();
    return currency === "CAD" ? null : `${currency || "Unknown currency"} amount (only Canadian dollars are supported)`;
  },
});
