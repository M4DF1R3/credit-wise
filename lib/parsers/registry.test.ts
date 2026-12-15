import { describe, expect, it } from "vitest";
import { MAX_ROWS, parseStatement } from "./registry";
import type { BankAdapter } from "./types";

const HEADER = '"Account Type","Account Number","Transaction Date","Cheque Number","Description 1","Description 2","CAD$","USD$"';

describe("parseStatement", () => {
  it("finds the header below junk lines at the top of the file", () => {
    const text = ["Statement export", "Generated 2026-01-31", "", HEADER, 'Visa,4510XXXXXXXX0001,1/3/2026,,"SAMPLE",,-4.75,'].join("\n");
    const result = parseStatement(text);
    expect(result.ok && result.transactions).toHaveLength(1);
  });

  it("rejects an empty file", () => {
    expect(parseStatement("")).toEqual({ ok: false, error: "The file is empty." });
  });

  it("rejects an unknown format and names the supported banks", () => {
    const result = parseStatement("Date,Description,Amount\n2026-01-01,X,1.00");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain("RBC Royal Bank");
  });

  it("rejects files over the row limit", () => {
    const rows = Array.from({ length: MAX_ROWS + 1 }, () => 'Visa,1,1/3/2026,,"X",,-1,');
    const result = parseStatement([HEADER, ...rows].join("\n"));
    expect(result.ok).toBe(false);
  });

  it("uses the first adapter whose detect() matches", () => {
    const fake = (id: string, match: boolean): BankAdapter => ({
      id,
      name: id,
      detect: () => match,
      parse: () => [],
    });
    const result = parseStatement("a,b\n1,2", [fake("no", false), fake("yes", true), fake("later", true)]);
    expect(result.ok && result.bank.id).toBe("yes");
  });
});
