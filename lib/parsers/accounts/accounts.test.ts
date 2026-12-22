import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { closingBalance, parseAccountStatement } from "./registry";

const fixture = (name: string) => readFileSync(join(__dirname, "../__fixtures__", name), "utf8");

function parse(text: string) {
  const result = parseAccountStatement(text);
  if (!result.ok) throw new Error(result.error);
  return result;
}

describe("TD chequing", () => {
  it("reads money out as negative, money in as positive, and the newest balance", () => {
    const r = parse(fixture("td-chequing-sample.csv"));
    expect(r.bank.id).toBe("td");
    expect(r.rows.map((t) => [t.date, t.amount, t.description])).toEqual([
      ["2026-02-27", 2100, "SAMPLE PAYROLL PAY"],
      ["2026-02-20", -500, "EXAMPLE CARD BILL PYMT"],
      ["2026-02-20", -60, "SEND E-TFR ***abc"],
      ["2026-02-03", -1300, "FAKE RENT CO"],
    ]);
    expect(r.closing).toEqual({ date: "2026-02-27", balance: 3265.45 });
  });
});

describe("Wealthsimple", () => {
  it("reads the activity export and skips other currencies", () => {
    const r = parse(fixture("wealthsimple-activity-sample.csv"));
    expect(r.bank.id).toBe("wealthsimple");
    expect(r.rows).toEqual([
      { date: "2026-02-02", amount: 1.25, description: "Interest" },
      { date: "2026-02-05", amount: -40, description: "Sample Person" },
    ]);
    expect(r.skipped).toHaveLength(1);
    expect(r.closing).toBeNull();
  });

  it("reads the monthly statement with its closing balance", () => {
    const r = parse(fixture("wealthsimple-statement-sample.csv"));
    expect(r.rows.map((t) => t.amount)).toEqual([2.5, -32.5]);
    expect(r.closing).toEqual({ date: "2026-02-10", balance: 970 });
  });

  it("refuses a file that mixes accounts", () => {
    const text = `${fixture("wealthsimple-activity-sample.csv")}2026-02-07,2026-02-07,SAMPLE2CAD,Savings,Interest,-,,CAD,3.00\n`;
    expect(parseAccountStatement(text)).toMatchObject({ ok: false, error: expect.stringContaining("more than one account") });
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
