import { describe, expect, it } from "vitest";
import { validateAccount, validateAccountUpload, validateBalance } from "./accounts";

const id = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const today = "2026-03-10";
const row = { date: "2026-03-01", amount: -4.255, description: "  PAY   BILL " };

describe("validateAccount", () => {
  it("cleans the name and checks the type", () => {
    expect(validateAccount({ name: "  TD   chequing ", kind: "chequing" })).toEqual({
      ok: true,
      value: { name: "TD chequing", kind: "chequing" },
    });
    expect(validateAccount({ name: "x", kind: "credit" }).ok).toBe(false);
    expect(validateAccount({ name: " ", kind: "chequing" }).ok).toBe(false);
    expect(validateAccount({ name: "x".repeat(61), kind: "chequing" }).ok).toBe(false);
  });

  it("refuses a name holding an account number", () => {
    expect(validateAccount({ name: "TD 1234-567 890", kind: "chequing" }).ok).toBe(false);
    expect(validateAccount({ name: "TD 1234", kind: "chequing" }).ok).toBe(true);
  });
});

describe("validateBalance", () => {
  it("rounds to cents and allows overdrafts and zero", () => {
    expect(validateBalance({ date: today, balance: -10.006 }, today)).toEqual({
      ok: true,
      value: { date: today, balance: -10.01 },
    });
    expect(validateBalance({ date: today, balance: 0 }, today).ok).toBe(true);
  });

  it("refuses future or invalid dates and non-numbers", () => {
    expect(validateBalance({ date: "2026-03-11", balance: 1 }, today).ok).toBe(false);
    expect(validateBalance({ date: "2026-02-30", balance: 1 }, today).ok).toBe(false);
    expect(validateBalance({ date: today, balance: null }, today).ok).toBe(false);
    expect(validateBalance({ date: today, balance: Infinity }, today).ok).toBe(false);
  });
});

describe("validateAccountUpload", () => {
  const ok = { accountId: id, bankId: "td", transactions: [row], closing: null };

  it("accepts clean rows, with or without a closing balance", () => {
    const res = validateAccountUpload(ok, ["td"], today);
    expect(res.ok && res.value.rows).toEqual([{ date: "2026-03-01", amount: -4.25, description: "PAY BILL" }]);
    const closing = { date: "2026-03-01", balance: 12 };
    const withClosing = validateAccountUpload({ ...ok, closing }, ["td"], today);
    expect(withClosing.ok && withClosing.value.closing).toEqual(closing);
  });

  it.each([
    { accountId: "nope" },
    { bankId: "other" },
    { transactions: [] },
    { transactions: [{ ...row, amount: "5" }] },
    { transactions: [{ ...row, date: "03/01/2026" }] },
    { transactions: [{ ...row, description: " " }] },
    { closing: { date: "2027-01-01", balance: 5 } },
  ])("refuses %j", (over) => {
    expect(validateAccountUpload({ ...ok, ...over }, ["td"], today).ok).toBe(false);
  });
});
