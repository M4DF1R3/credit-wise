import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseStatement } from "../registry";
import { closingBalance, parseAccountStatement } from "./registry";

const fixture = (name: string) => readFileSync(join(__dirname, "../__fixtures__", name), "utf8");

function parse(text: string) {
  const result = parseAccountStatement(text);
  if (!result.ok) throw new Error(result.error);
  return result;
}

describe("TD chequing", () => {
  const expected = [
    ["2026-02-03", -1300, "FAKE RENT CO"],
    ["2026-02-20", -60, "SEND E-TFR ***abc"],
    ["2026-02-20", -500, "AB123 TFR-TO C/C"],
    ["2026-02-27", 2100, "SAMPLE PAYROLL PAY"],
  ];
  const text = fixture("td-chequing-sample.csv");

  it("reads money out as negative, money in as positive, and the newest balance", () => {
    const r = parse(text);
    expect(r.bank.id).toBe("td");
    expect(r.rows.map((t) => [t.date, t.amount, t.description])).toEqual(expected);
    expect(r.closing).toEqual({ date: "2026-02-27", balance: 3265.4 });
  });

  it("also reads mm/dd/yyyy dates", () => {
    const r = parse(text.replace(/(\d{4})-(\d{2})-(\d{2})/g, "$2/$3/$1"));
    expect(r.rows.map((t) => [t.date, t.amount, t.description])).toEqual(expected);
  });

  it("isn't mistaken for a credit card statement on the upload page", () => {
    expect(parseStatement(text).ok).toBe(false);
  });
});

describe("Wealthsimple", () => {
  const text = fixture("wealthsimple-sample.csv");

  it("reads completed Canadian-dollar rows, naming those without a payee by type", () => {
    const r = parse(text);
    expect(r.bank.id).toBe("wealthsimple");
    expect(r.rows).toEqual([
      { date: "2026-02-05", amount: 900, description: "SAMPLE EMPLOYER" },
      { date: "2026-02-08", amount: -135.13, description: "Fake Card Co" },
      { date: "2026-02-10", amount: -1000, description: "Internal Transfer" },
      { date: "2026-02-28", amount: 2.57, description: "Interest" },
    ]);
    expect(r.skipped.map((s) => s.reason)).toEqual([
      "Not completed (Pending)",
      "USD amount (only Canadian dollars are supported)",
    ]);
    expect(r.closing).toBeNull();
  });

  it("never returns payee emails, notes or account numbers", () => {
    const out = JSON.stringify(parse(text));
    for (const secret of ["person@example.com", "private note", "00000001"]) expect(out).not.toContain(secret);
  });

  it("refuses a file that mixes accounts", () => {
    const mixed = `${text}2026-03-01,09:00:00,00000002,Savings,Savings,Interest,,Completed,,,3.00,CAD,,\n`;
    expect(parseAccountStatement(mixed)).toMatchObject({ ok: false, error: expect.stringContaining("more than one account") });
  });
});

describe("closingBalance", () => {
  const tx = (date: string, amount: number, balance?: number) => ({ date, amount, balance, description: "x", bank: "TD" });

  it("works out the order from the balances when every row shares a day", () => {
    // Positive = money out here, as adapters return it.
    const oldestFirst = [tx("2026-01-01", 10, 90), tx("2026-01-01", 20, 70), tx("2026-01-01", -5, 75)];
    expect(closingBalance(oldestFirst)?.balance).toBe(75);
    expect(closingBalance([...oldestFirst].reverse())?.balance).toBe(75);
  });

  it("gives up when the balances don't add up or are missing", () => {
    expect(closingBalance([tx("2026-01-01", 10, 90), tx("2026-01-02", 20, 100)])).toBeNull();
    expect(closingBalance([tx("2026-01-01", 10)])).toBeNull();
    expect(closingBalance([])).toBeNull();
  });
});
