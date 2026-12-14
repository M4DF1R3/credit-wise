/**
 * Minimal RFC 4180 CSV reader plus byte decoding. Pure functions: safe on the
 * server and in the browser. Nothing here keeps a copy of the input.
 */

/**
 * Decode file bytes to text. Tries strict UTF-8 first (stripping a BOM), and
 * falls back to Windows-1252, which is what many Canadian bank exports use for
 * accented French text.
 */
export function decodeCsvBytes(bytes: Uint8Array): { text: string; encoding: "utf-8" | "windows-1252" } {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
    return { text, encoding: "utf-8" };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" };
  }
}

/**
 * Split CSV text into rows of cells. Handles quoted fields, escaped quotes
 * (""), commas and newlines inside quotes, and CRLF / LF / CR line endings.
 * Rows that are entirely empty are dropped.
 *
 * Each row also carries its 1-based starting line number so the preview can
 * point the user at problem rows.
 */
export function readCsv(text: string): { cells: string[]; line: number }[] {
  const out: { cells: string[]; line: number }[] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let rowStart = 1;
  let i = 0;

  if (text.charCodeAt(0) === 0xfeff) i = 1; // stray BOM

  const endRow = () => {
    row.push(field);
    field = "";
    if (row.some((c) => c.trim() !== "")) out.push({ cells: row, line: rowStart });
    row = [];
  };

  for (; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === "\n") line++;
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
      line++;
      rowStart = line;
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) endRow();
  return out;
}

/**
 * Pair data rows with a header. Extra trailing cells (RBC adds a trailing
 * comma to every data row) are ignored; missing cells become "".
 */
export function toRecords(headers: string[], rows: string[][]): Record<string, string>[] {
  return rows.map((cells) => {
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = (cells[idx] ?? "").trim();
    });
    return rec;
  });
}

/** Lowercase, trim and collapse whitespace so header matching is forgiving. */
export function normalizeHeader(h: string): string {
  return h.replace(/^﻿/, "").trim().toLowerCase().replace(/\s+/g, " ");
}
