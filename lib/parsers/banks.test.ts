import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decodeCsvBytes } from "./csv";
import { parseStatement } from "./registry";

function parseFixture(name: string) {
  const { text } = decodeCsvBytes(new Uint8Array(readFileSync(join(__dirname, "__fixtures__", name))));
  const result = parseStatement(text);
  if (!result.ok) throw new Error(result.error);
  return result;
}

const brief = (r: ReturnType<typeof parseFixture>) =>
  r.transactions.map((t) => [t.date, t.amount, t.description, t.cardLast4 ?? null]);

describe("CIBC (headerless, debit/credit columns)", () => {
  const r = parseFixture("cibc-sample.csv");
  it("detects CIBC and parses every row", () => {
    expect(r.bank.id).toBe("cibc");
    expect(r.skipped).toEqual([]);
    expect(brief(r)).toEqual([
      ["2026-01-10", 10, "SAMPLE TRANSIT WEB ANYTOWN, BC", "0001"],
      ["2026-01-10", -120.5, "PAYMENT THANK YOU/PAIEMEN T MERCI", "0001"],
      ["2026-01-08", 29.99, "EXAMPLE WAREHOUSE CA OTTAWA, ON", "0001"],
      ["2026-01-07", 54.82, "Example.com*Shop Toronto, ON", "0001"],
      ["2026-01-05", 29.4, "EXAMPLE SUB SERVICE SAN FRANCISCO, CA", "0001"],
      // A negative debit is a reversal and stays negative.
      ["2026-01-03", -5, "FAKE GROCER #12 VANCOUVER, BC", "0001"],
    ]);
  });
});

describe("TD (headerless, debit/credit/balance columns)", () => {
  const r = parseFixture("td-sample.csv");
  it("detects TD and parses every row", () => {
    expect(r.bank.id).toBe("td");
    expect(r.skipped).toEqual([]);
    expect(brief(r)).toEqual([
      ["2026-01-25", 11.16, "EXAMPLE PARKING S2P", null],
      ["2026-01-24", 68.23, "SAMPLE SUPERMARKET #003", null],
      ["2026-01-13", -25.65, "PAYMENT - THANK YOU", null],
      ["2026-01-12", 16.75, "FAKE BOOKSTORE, CAMPUS", null],
      ["2026-01-05", 99.75, "TEST RAMEN HOUSE", null],
    ]);
  });
});

describe("Canadian Tire Triangle (summary lines above the header)", () => {
  const r = parseFixture("ctfs-sample.csv");
  it("finds the header and forces payments/returns negative", () => {
    expect(r.bank.id).toBe("ctfs");
    expect(r.skipped).toEqual([]);
    expect(brief(r)).toEqual([
      ["2026-01-30", 3.14, "SAMPLE HOME STORE #00001", null],
      ["2026-01-30", 12.59, "SAMPLE HOME STORE #00001", null],
      ["2026-01-20", -5, "PAYMENT RECEIVED - THANK YOU", null],
      ["2026-01-15", -2, "SAMPLE HOME STORE #00001", null],
    ]);
  });
});

describe("MBNA (purchases negative)", () => {
  const r = parseFixture("mbna-sample.csv");
  it("detects MBNA and flips the sign", () => {
    expect(r.bank.id).toBe("mbna");
    expect(brief(r)).toEqual([
      ["2026-01-08", 12.04, "SAMPLE MKTP CA*AB12CD34 TORONTO ON", null],
      ["2026-01-09", 235.31, "Example.ca*XY98ZW76 TORONTO ON", null],
      ["2026-01-13", -12.04, "SAMPLE MKTP CA TORONTO ON", null],
    ]);
  });
});

describe("headerless detection", () => {
  it("does not confuse CIBC (yyyy-mm-dd) with TD (mm/dd/yyyy)", () => {
    const cibcRow = '2026-01-10,"X",1.00,,';
    const tdRow = "01/10/2026,X,1.00,,1.00";
    expect(parseStatement(cibcRow).ok && (parseStatement(cibcRow) as { bank: { id: string } }).bank.id).toBe("cibc");
    expect(parseStatement(tdRow).ok && (parseStatement(tdRow) as { bank: { id: string } }).bank.id).toBe("td");
  });

  it("rejects headerless rows with both debit and credit filled", () => {
    expect(parseStatement("01/10/2026,X,1.00,2.00,1.00").ok).toBe(false);
  });

  it("keeps every row when a description contains a stray quote", () => {
    const r = parseStatement(['01/23/2026,BEST BUY 55" TV,500.00,,503.00', "01/24/2026,B,2.00,,505.00"].join("\n"));
    expect(r.ok && r.transactions.map((t) => t.amount)).toEqual([500, 2]);
  });

  it("tolerates a junk footer row in a headerless file", () => {
    const r = parseStatement(["01/10/2026,A,1.00,,1.00", "01/11/2026,B,2.00,,3.00", "Total,,3.00,,"].join("\n"));
    expect(r.ok && r.transactions).toHaveLength(2);
    expect(r.ok && r.skipped).toEqual([{ line: 3, reason: "Unreadable date" }]);
  });
});
