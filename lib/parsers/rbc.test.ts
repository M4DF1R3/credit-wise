import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decodeCsvBytes } from "./csv";
import { rbc } from "./rbc";
import { parseStatement } from "./registry";

const fixture = (name: string) => new Uint8Array(readFileSync(join(__dirname, "__fixtures__", name)));

const RBC_HEADERS = [
  "Account Type",
  "Account Number",
  "Transaction Date",
  "Cheque Number",
  "Description 1",
  "Description 2",
  "CAD$",
  "USD$",
];

describe("rbc.detect", () => {
  it("accepts the RBC header row", () => {
    expect(rbc.detect(RBC_HEADERS, [])).toBe(true);
  });

  it("is forgiving about case and spacing", () => {
    expect(rbc.detect(RBC_HEADERS.map((h) => ` ${h.toUpperCase()} `), [])).toBe(true);
  });

  it("rejects other layouts", () => {
    expect(rbc.detect(["Date", "Description", "Debit", "Credit", "Balance"], [])).toBe(false);
    expect(rbc.detect(["Transaction Date", "Description 1", "CAD$"], [])).toBe(false);
  });
});

describe("RBC sample statement", () => {
  const { text, encoding } = decodeCsvBytes(fixture("rbc-sample.csv"));
  const result = parseStatement(text);
  if (!result.ok) throw new Error(result.error);

  it("is detected as RBC", () => {
    expect(encoding).toBe("utf-8");
    expect(result.bank).toEqual({ id: "rbc", name: "RBC Royal Bank" });
  });

  it("normalizes dates, flips signs and keeps card last 4", () => {
    expect(result.transactions).toEqual([
      { date: "2026-01-03", amount: 4.75, description: "SAMPLE COFFEE CO #101 TORONTO ON", bank: "RBC Royal Bank", cardLast4: "0001" },
      { date: "2026-01-05", amount: 87.12, description: "EXAMPLE GROCER 0042 OTTAWA ON", bank: "RBC Royal Bank", cardLast4: "0001" },
      { date: "2026-01-09", amount: 16.99, description: "STREAMFLIX.EXAMPLE", bank: "RBC Royal Bank", cardLast4: "0001" },
      { date: "2026-01-12", amount: 1249, description: "ACME HARDWARE, INC. MONTREAL QC", bank: "RBC Royal Bank", cardLast4: "0001" },
      { date: "2026-01-15", amount: 16.74, description: "WEB STORE EXAMPLE", bank: "RBC Royal Bank", cardLast4: "0001" },
      { date: "2026-01-18", amount: -25.3, description: "EXAMPLE GROCER 0042 OTTAWA ON", bank: "RBC Royal Bank", cardLast4: "0001" },
      { date: "2026-01-20", amount: -500, description: "PAYMENT - THANK YOU", bank: "RBC Royal Bank", cardLast4: "0001" },
      { date: "2026-01-21", amount: 3.35, description: "TEST TRANSIT AUTHORITY", bank: "RBC Royal Bank", cardLast4: "0002" },
    ]);
  });

  it("reports non-card and unreadable rows with their line numbers", () => {
    expect(result.skipped).toEqual([
      { line: 10, reason: "Not a credit card account (Chequing)" },
      { line: 11, reason: "Unreadable date" },
    ]);
  });
});

describe("RBC Windows-1252 export", () => {
  it("decodes French accents", () => {
    const { text, encoding } = decodeCsvBytes(fixture("rbc-windows1252.csv"));
    expect(encoding).toBe("windows-1252");
    const result = parseStatement(text);
    if (!result.ok) throw new Error(result.error);
    expect(result.transactions.map((t) => t.description)).toEqual([
      "CAFÉ EXEMPLE MONTRÉAL QC",
      "DÉPANNEUR TEST QUÉBEC QC",
    ]);
  });
});

describe("rbc.parse edge cases", () => {
  const row = (over: Record<string, string>) => ({
    "Account Type": "Visa",
    "Account Number": "4510XXXXXXXX0001",
    "Transaction Date": "1/3/2026",
    "Cheque Number": "",
    "Description 1": "SAMPLE",
    "Description 2": "",
    CAD$: "-1.00",
    USD$: "",
    ...over,
  });

  it("skips US-dollar rows instead of counting them as CAD", () => {
    const reasons: string[] = [];
    expect(rbc.parse([row({ CAD$: "", USD$: "-9.99" })], { skip: (_r, why) => reasons.push(why) })).toEqual([]);
    expect(reasons).toEqual(["US-dollar amount (not supported yet)"]);
  });

  it("skips Line of Credit rows", () => {
    const reasons: string[] = [];
    expect(rbc.parse([row({ "Account Type": "Line of Credit" })], { skip: (_r, why) => reasons.push(why) })).toEqual([]);
    expect(reasons).toEqual(["Not a credit card account (Line of Credit)"]);
  });

  it("falls back to Description 2 when Description 1 is empty", () => {
    expect(rbc.parse([row({ "Description 1": "", "Description 2": "OTHER TEXT" })])[0].description).toBe("OTHER TEXT");
  });

  it("skips rows with no amount or description", () => {
    const reasons: string[] = [];
    const ctx = { skip: (_r: unknown, reason: string) => reasons.push(reason) };
    expect(rbc.parse([row({ CAD$: "" }), row({ "Description 1": "" })], ctx)).toEqual([]);
    expect(reasons).toEqual(["Missing amount", "Missing description"]);
  });

  it("omits cardLast4 when the account number has no digits", () => {
    expect(rbc.parse([row({ "Account Number": "XXXX" })])[0]).not.toHaveProperty("cardLast4");
  });

  it("does not produce -0 for zero amounts", () => {
    expect(Object.is(rbc.parse([row({ CAD$: "0.00" })])[0].amount, 0)).toBe(true);
  });
});
