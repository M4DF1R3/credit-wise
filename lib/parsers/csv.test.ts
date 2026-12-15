import { describe, expect, it } from "vitest";
import { CsvError, MAX_CELLS_PER_ROW, decodeCsvBytes, readCsv, toRecords } from "./csv";

describe("readCsv", () => {
  it("handles quotes, escaped quotes, embedded commas and newlines", () => {
    const rows = readCsv('a,"b, c","say ""hi"""\n"multi\nline",x,y\n');
    expect(rows.map((r) => r.cells)).toEqual([
      ["a", "b, c", 'say "hi"'],
      ["multi\nline", "x", "y"],
    ]);
    expect(rows.map((r) => r.line)).toEqual([1, 2]);
  });

  it("handles CRLF, CR, a missing final newline and blank lines", () => {
    const rows = readCsv("a,b\r\n\r\nc,d\re,f");
    expect(rows.map((r) => r.cells)).toEqual([
      ["a", "b"],
      ["c", "d"],
      ["e", "f"],
    ]);
    expect(rows.map((r) => r.line)).toEqual([1, 3, 4]);
  });

  it("keeps a quote inside an unquoted field as a literal", () => {
    const rows = readCsv('01/23/2026,BEST BUY 55" TV,500.00,,503.00\n01/24/2026,NEXT,1.00,,504.00');
    expect(rows.map((r) => r.cells)).toEqual([
      ["01/23/2026", 'BEST BUY 55" TV', "500.00", "", "503.00"],
      ["01/24/2026", "NEXT", "1.00", "", "504.00"],
    ]);
  });

  it("rejects an unclosed quote instead of swallowing the rest of the file", () => {
    expect(() => readCsv('a,"open\nb,c\nd,e')).toThrow(CsvError);
    expect(() => readCsv('a,"open\nb,c\nd,e')).toThrow(/Line 1/);
  });

  it("rejects absurdly wide rows", () => {
    expect(() => readCsv("x,".repeat(MAX_CELLS_PER_ROW + 1))).toThrow(CsvError);
  });

  it("strips a BOM", () => {
    expect(readCsv("﻿a,b")[0].cells).toEqual(["a", "b"]);
  });
});

describe("toRecords", () => {
  it("ignores extra trailing cells and fills missing ones", () => {
    expect(toRecords(["x", "y"], [["1", "2", ""], ["3"]])).toEqual([
      { x: "1", y: "2" },
      { x: "3", y: "" },
    ]);
  });
});

describe("decodeCsvBytes", () => {
  it("reads UTF-8 with a BOM", () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("CAFÉ")]);
    expect(decodeCsvBytes(bytes)).toEqual({ text: "CAFÉ", encoding: "utf-8" });
  });

  it("falls back to Windows-1252 for invalid UTF-8", () => {
    const bytes = new Uint8Array([0x43, 0x41, 0x46, 0xc9]); // "CAFÉ" in Windows-1252
    expect(decodeCsvBytes(bytes)).toEqual({ text: "CAFÉ", encoding: "windows-1252" });
  });
});
