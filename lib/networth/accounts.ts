import { cleanDescription } from "@/lib/parsers/normalize";
import { isIsoDate, isUuid, MAX_DESCRIPTION, MAX_ROWS } from "@/lib/transactions/validate";

/**
 * The accounts that make up a user's net worth, and checks for what the
 * browser asks the server to save about them. Pure.
 */

/** `group` is where an account counts. `csv`: its transactions can be uploaded. Ids match the database check. */
export const ACCOUNT_KINDS = [
  { id: "chequing", name: "Chequing", group: "cash", csv: true },
  { id: "savings", name: "Savings", group: "cash", csv: true },
  { id: "tfsa", name: "TFSA", group: "investments", csv: false },
  { id: "fhsa", name: "FHSA", group: "investments", csv: false },
  { id: "rrsp", name: "RRSP", group: "investments", csv: false },
  { id: "non_registered", name: "Non-registered investments", group: "investments", csv: false },
  { id: "other_asset", name: "Other asset", group: "assets", csv: false },
  { id: "debt", name: "Debt", group: "debts", csv: false },
] as const;

export type AccountKind = (typeof ACCOUNT_KINDS)[number]["id"];
export type AccountGroup = (typeof ACCOUNT_KINDS)[number]["group"];

export const GROUP_NAMES: Record<AccountGroup, string> = {
  cash: "Cash",
  investments: "Investments",
  assets: "Other assets",
  debts: "Debts",
};

const kinds = new Map<string, (typeof ACCOUNT_KINDS)[number]>(ACCOUNT_KINDS.map((k) => [k.id, k]));

export function isAccountKind(value: unknown): value is AccountKind {
  return typeof value === "string" && kinds.has(value);
}

export function kindInfo(kind: AccountKind) {
  return kinds.get(kind)!;
}

export const MAX_ACCOUNT_NAME = 60;
/** Fits numeric(12, 2). */
const MAX_MONEY = 1_000_000_000;

type Checked<T> = { ok: true; value: T } | { ok: false; error: string };
const bad = (error: string) => ({ ok: false as const, error });
const fields = (input: unknown) => (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
const cents = (n: number) => Math.round(n * 100) / 100;

/** A balance's date: a real day, not in the future. `today` is the server's UTC date, never behind Canada's. */
function validDay(value: unknown, today: string): value is string {
  return isIsoDate(value) && value <= today;
}

export type AccountDetails = { name: string; kind: AccountKind };

export function validateAccount(input: unknown): Checked<AccountDetails> {
  const { name, kind } = fields(input);
  const clean = typeof name === "string" ? cleanDescription(name) : "";
  if (!clean) return bad("Give the account a name.");
  if (clean.length > MAX_ACCOUNT_NAME) return bad(`Names can be up to ${MAX_ACCOUNT_NAME} characters.`);
  if (/\d{7,}/.test(clean.replace(/[\s-]/g, ""))) return bad("Leave the account number out of the name.");
  if (!isAccountKind(kind)) return bad("Choose the type of account.");
  return { ok: true, value: { name: clean, kind } };
}

export type BalanceEntry = { date: string; balance: number };

export function validateBalance(input: unknown, today: string): Checked<BalanceEntry> {
  const { date, balance } = fields(input);
  if (typeof balance !== "number" || !Number.isFinite(balance) || Math.abs(balance) > MAX_MONEY) {
    return bad("Enter the balance as a number, like 1250.00.");
  }
  if (!validDay(date, today)) return bad("Choose a date that isn't in the future.");
  return { ok: true, value: { date, balance: cents(balance) } };
}

export type AccountRow = { date: string; amount: number; description: string };
export type AccountUpload = {
  accountId: string;
  bankId: string;
  rows: AccountRow[];
  /** The balance the file ends on, when the user chose to use it. */
  closing: BalanceEntry | null;
};

export function validateAccountUpload(input: unknown, bankIds: readonly string[], today: string): Checked<AccountUpload> {
  const { accountId, bankId, transactions, closing } = fields(input);
  if (!isUuid(accountId)) return bad("That account doesn't exist.");
  if (typeof bankId !== "string" || !bankIds.includes(bankId)) return bad("Unknown bank.");
  if (!Array.isArray(transactions) || transactions.length === 0) return bad("Nothing to save.");
  if (transactions.length > MAX_ROWS) {
    return bad(`That's more than ${MAX_ROWS} transactions. Export a shorter date range and save it in parts.`);
  }
  const rows: AccountRow[] = [];
  for (const raw of transactions) {
    const t = fields(raw);
    if (!isIsoDate(t.date)) return bad("A transaction has an invalid date.");
    if (typeof t.amount !== "number" || !Number.isFinite(t.amount) || Math.abs(t.amount) > MAX_MONEY) {
      return bad("A transaction has an invalid amount.");
    }
    const description = typeof t.description === "string" ? cleanDescription(t.description).slice(0, MAX_DESCRIPTION) : "";
    if (!description) return bad("A transaction has no description.");
    rows.push({ date: t.date, amount: cents(t.amount), description });
  }
  if (closing === null || closing === undefined) return { ok: true, value: { accountId, bankId, rows, closing: null } };
  const end = validateBalance(closing, today);
  if (!end.ok) return end;
  return { ok: true, value: { accountId, bankId, rows, closing: end.value } };
}
