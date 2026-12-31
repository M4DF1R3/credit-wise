/** A normalized card transaction. See CLAUDE.md "CSV ingestion". */
export type Transaction = {
  /** ISO yyyy-mm-dd */
  date: string;
  /** positive = spend, negative = payment/refund */
  amount: number;
  /** raw merchant text (encrypted at rest once saved) */
  description: string;
  bank: string;
  cardLast4?: string;
  /** Bank account exports: the running balance after this row. */
  balance?: number;
  /** Bank account exports: which account the row is from. Only compared in the browser, never saved. */
  account?: string;
};

/**
 * One CSV data row, keyed by the header cell text exactly as it appears in the
 * file. For headerless formats the keys are column indexes: "0", "1", …
 */
export type CsvRecord = Record<string, string>;

/** A row the adapter chose not to import, with a reason the user can read. */
export type SkippedRow = {
  /** 1-based line number in the file, for display */
  line: number;
  reason: string;
};

export type ParseContext = {
  skip(row: CsvRecord, reason: string): void;
};

export type BankAdapter = {
  /** Stable id, e.g. "rbc". */
  id: string;
  /** Human-readable bank name, also stored as Transaction.bank. */
  name: string;
  /**
   * True when the file has no header row: detect() then receives the first
   * data row as `headers`, and that row is parsed as data too.
   */
  headerless?: boolean;
  /** True when this header row (plus a few sample rows) looks like this bank's export. */
  detect(headers: string[], sampleRows: string[][]): boolean;
  /** Turn data rows into transactions. Rows that aren't transactions are reported via ctx.skip. */
  parse(rows: CsvRecord[], ctx?: ParseContext): Transaction[];
};
