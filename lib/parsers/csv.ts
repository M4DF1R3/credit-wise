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

/** Rows wider than this are not statements; refusing them keeps a hostile file from exhausting memory. */
export const MAX_CELLS_PER_ROW = 200;

/** Thrown when the text can't be read as CSV at all. The message is safe to show the user. */
export class CsvError extends Error {}

/**
 * Split CSV text into rows of cells. Handles quoted fields, escaped quotes
 * (""), commas and newlines inside quotes, and CRLF / LF / CR line endings.
 * Rows that are entirely empty are dropped. A quote only opens a quoted
 * field at the start of a field (RFC 4180); elsewhere it is a literal
 * character, so `55" TV` can't swallow the rest of the file.
 *
 * Throws CsvError for an unclosed quote or a row wider than MAX_CELLS_PER_ROW.
 *
 * Each row also carries its 1-based starting line number so the preview can
 * point the user at problem rows.
 */
export function readCsv(text: string): { cells: string[]; line: number }[] {
  const out: { cells: string[]; line: number }[] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldStarted = false;
  let quoteLine = 0;
  let line = 1;
  let rowStart = 1;
  let i = 0;

  if (text.charCodeAt(0) === 0xfeff) i = 1; // stray BOM

  const endField = () => {
    row.push(field);
    field = "";
    fieldStarted = false;
    if (row.length > MAX_CELLS_PER_ROW) {
      throw new CsvError(`Line ${rowStart} has more than ${MAX_CELLS_PER_ROW} columns. This doesn't look like a statement.`);
    }
  };
  const endRow = () => {
    endField();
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
    if (ch === '"' && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
      quoteLine = line;
    } else if (ch === ",") {
      endField();
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
      line++;
      rowStart = line;
    } else {
      field += ch;
      fieldStarted = true;
    }
  }
  if (inQuotes) throw new CsvError(`Line ${quoteLine} opens a quote that never closes, so the file can't be read reliably.`);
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
