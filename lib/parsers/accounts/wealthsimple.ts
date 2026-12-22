import { defineCsvAdapter, type CellGetter } from "../generic";

/**
 * Wealthsimple exports, for chequing and savings. Money in is positive. Column
 * order varies, so columns are only found by name.
 *
 * Built from public descriptions of the format, not from a real file: check it
 * against one before relying on it.
 */
const cadOnly = (get: CellGetter) => {
  const currency = get("currency").trim().toUpperCase();
  return currency === "" || currency === "CAD" ? null : `${currency} amount (only Canadian dollars are supported)`;
};

/** Activity → Download activities, or a custom activity statement. No running balance; can hold several accounts. */
export const wealthsimpleActivity = defineCsvAdapter({
  id: "wealthsimple",
  name: "Wealthsimple",
  layout: { type: "header", required: ["activity_type", "net_cash_amount"] },
  date: ["transaction_date", "effective_date"],
  dateOrder: "YMD",
  description: ["description", "name", "activity_sub_type", "activity_type"],
  amount: { kind: "signed", column: "net_cash_amount", spendIs: "negative" },
  account: "account_id",
  skipRow: cadOnly,
});

/** Monthly statement CSV: one account, with a running balance. */
export const wealthsimpleStatement = defineCsvAdapter({
  id: "wealthsimple",
  name: "Wealthsimple",
  layout: { type: "header", required: ["date", "transaction", "description", "amount", "balance"] },
  date: "date",
  dateOrder: "YMD",
  description: ["description", "transaction"],
  amount: { kind: "signed", column: "amount", spendIs: "negative" },
  balance: "balance",
  skipRow: cadOnly,
});
