import { CsvError, readCsv, toRecords } from "./csv";
import { cibc } from "./cibc";
import { ctfs } from "./ctfs";
import { mbna } from "./mbna";
import { rbc } from "./rbc";
import { td } from "./td";
import type { BankAdapter, CsvRecord, SkippedRow, Transaction } from "./types";

/**
 * Every supported bank. Add new adapters here. Adapters that look for a header
 * row go first, so a header is never mistaken for a headerless data row.
 */
export const adapters: readonly BankAdapter[] = [rbc, ctfs, mbna, cibc, td];

/** How far into the file to look for the header row, past any junk lines at the top. */
const HEADER_SEARCH_ROWS = 15;
const SAMPLE_ROWS = 5;

/** Hard cap on data rows, so a malicious or mistaken file can't freeze the tab. */
export const MAX_ROWS = 20_000;

export type StatementParseResult =
  | {
      ok: true;
      bank: { id: string; name: string };
      transactions: Transaction[];
      skipped: SkippedRow[];
    }
  | { ok: false; error: string };

/** Pick the adapter whose detect() accepts some row near the top of the file. */
export function detectAdapter(
  rows: string[][],
  list: readonly BankAdapter[] = adapters,
): { adapter: BankAdapter; headerIndex: number } | null {
  const limit = Math.min(rows.length, HEADER_SEARCH_ROWS);
  for (let i = 0; i < limit; i++) {
    const sample = rows.slice(i + 1, i + 1 + SAMPLE_ROWS);
    const adapter = list.find((a) => a.detect(rows[i], sample));
    if (adapter) return { adapter, headerIndex: i };
  }
  return null;
}

/**
 * Parse decoded CSV text into normalized transactions. Runs entirely in
 * memory; the caller is responsible for discarding the original file.
 */
export function parseStatement(text: string, list: readonly BankAdapter[] = adapters): StatementParseResult {
  let parsed: ReturnType<typeof readCsv>;
  try {
    parsed = readCsv(text);
  } catch (e) {
    if (e instanceof CsvError) return { ok: false, error: e.message };
    throw e;
  }
  if (parsed.length === 0) return { ok: false, error: "The file is empty." };

  const found = detectAdapter(
    parsed.map((r) => r.cells),
    list,
  );
  if (!found) {
    return {
      ok: false,
      error: "We don't recognize this file's format yet. Supported so far: " + [...new Set(list.map((a) => a.name))].join(", ") + ".",
    };
  }

  const { adapter, headerIndex } = found;
  const dataRows = parsed.slice(adapter.headerless ? headerIndex : headerIndex + 1);
  const headers = adapter.headerless
    ? Array.from({ length: dataRows.reduce((n, r) => Math.max(n, r.cells.length), 0) }, (_, i) => String(i))
    : parsed[headerIndex].cells;
  if (dataRows.length > MAX_ROWS) {
    return { ok: false, error: `This file has more than ${MAX_ROWS.toLocaleString("en-CA")} rows. Try a shorter date range.` };
  }

  const records = toRecords(
    headers,
    dataRows.map((r) => r.cells),
  );
  const lineOf = new Map<CsvRecord, number>(records.map((rec, i) => [rec, dataRows[i].line]));
  const skipped: SkippedRow[] = [];
  const transactions = adapter.parse(records, {
    skip(row, reason) {
      skipped.push({ line: lineOf.get(row) ?? 0, reason });
    },
  });

  return { ok: true, bank: { id: adapter.id, name: adapter.name }, transactions, skipped };
}
