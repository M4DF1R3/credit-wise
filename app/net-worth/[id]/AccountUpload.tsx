"use client";

import { useRef, useState, useTransition } from "react";
import { dayLong, money, signedMoney } from "@/lib/networth/format";
import { accountBankNames, parseAccountStatement, type AccountParseResult } from "@/lib/parsers/accounts/registry";
import { readCsvFile } from "@/lib/parsers/file";
import { uploadAccountTransactions } from "../actions";

const PREVIEW_ROWS = 10;

type Parsed = Extract<AccountParseResult, { ok: true }>;
type State =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  | { kind: "parsed"; fileName: string; result: Parsed }
  | { kind: "saved"; inserted: number; duplicates: number };

/** Upload a chequing or savings CSV into one account. Read in the browser; only confirmed rows are sent. */
export default function AccountUpload({
  accountId,
  balanceDate,
}: {
  accountId: string;
  /** The day the account's current balance was set for. */
  balanceDate: string | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ kind: "idle" });

  async function choose(file: File | undefined) {
    if (input.current) input.current.value = ""; // drop the browser's reference to the file
    if (!file) return;
    const read = await readCsvFile(file);
    if (!read.ok) return setState({ kind: "error", message: read.error });
    const result = parseAccountStatement(read.text);
    if (!result.ok) return setState({ kind: "error", message: result.error });
    if (result.rows.length === 0) {
      return setState({ kind: "error", message: "We recognized the file but found no transactions in it." });
    }
    setState({ kind: "parsed", fileName: file.name, result });
  }

  if (state.kind === "parsed") {
    return (
      <Preview
        accountId={accountId}
        balanceDate={balanceDate}
        fileName={state.fileName}
        result={state.result}
        onCancel={() => setState({ kind: "idle" })}
        onSaved={(inserted, duplicates) => setState({ kind: "saved", inserted, duplicates })}
      />
    );
  }

  return (
    <div className="worth-tools">
      {state.kind === "saved" && (
        <p className="notice notice-success" role="status">
          Saved {state.inserted} {state.inserted === 1 ? "transaction" : "transactions"}.
          {state.duplicates > 0 && ` ${state.duplicates} already saved from an earlier upload.`}
        </p>
      )}
      {state.kind === "error" && (
        <p className="notice notice-error" role="alert">
          {state.message}
        </p>
      )}
      <button type="button" className="secondary small" onClick={() => input.current?.click()}>
        Upload a CSV
      </button>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        hidden
        aria-label="Bank account CSV"
        onChange={(e) => void choose(e.target.files?.[0])}
      />
      <p className="fine-print">
        Works with {accountBankNames.join(" and ")} chequing and savings exports. Your file is read in your browser and
        is never uploaded or stored.
      </p>
    </div>
  );
}

function Preview({
  accountId,
  balanceDate,
  fileName,
  result,
  onCancel,
  onSaved,
}: {
  accountId: string;
  balanceDate: string | null;
  fileName: string;
  result: Parsed;
  onCancel(): void;
  onSaved(inserted: number, duplicates: number): void;
}) {
  const { bank, rows, skipped } = result;
  // An older file's closing balance says nothing about the account today.
  const closing = result.closing && (!balanceDate || result.closing.date >= balanceDate) ? result.closing : null;
  const [useClosing, setUseClosing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dates = rows.map((r) => r.date).sort();
  const total = (keep: (n: number) => boolean) => rows.reduce((sum, r) => (keep(r.amount) ? sum + r.amount : sum), 0);
  const facts = [
    ["File", fileName],
    ["Bank", bank.name],
    ["Dates", `${dayLong(dates[0])} – ${dayLong(dates[dates.length - 1])}`],
    ["Transactions", String(rows.length)],
    ["Money in", money(total((n) => n > 0))],
    ["Money out", money(Math.abs(total((n) => n < 0)))],
  ];

  function save() {
    setError(null);
    startTransition(async () => {
      try {
        const saved = await uploadAccountTransactions({
          accountId,
          bankId: bank.id,
          transactions: rows,
          closing: useClosing ? closing : null,
        });
        if (saved.ok) onSaved(saved.inserted, saved.duplicates);
        else setError(saved.error);
      } catch {
        setError("We couldn't reach the server. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="worth-panel worth-tools">
      <div className="summary">
        {facts.map(([label, value]) => (
          <div key={label}>
            <span className="summary-label">{label}</span>
            <span className="summary-value">{value}</span>
          </div>
        ))}
      </div>
      {closing && (
        <label className="worth-check">
          <input type="checkbox" checked={useClosing} onChange={(e) => setUseClosing(e.target.checked)} />
          <span>
            Set the balance to {money(closing.balance)}, what the file shows for {dayLong(closing.date)}
          </span>
        </label>
      )}
      {!(closing && useClosing) && balanceDate && (
        <p className="muted">
          Your balance already counts everything up to {dayLong(balanceDate)}, so only transactions after that day change
          it.
        </p>
      )}
      {skipped.length > 0 && (
        <details className="notice">
          <summary>
            {skipped.length} {skipped.length === 1 ? "row was" : "rows were"} skipped
          </summary>
          <ul>
            {skipped.map((s, i) => (
              <li key={i}>
                Line {s.line}: {s.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
      <table className="mini-table">
        <tbody>
          {rows.slice(0, PREVIEW_ROWS).map((r, i) => (
            <tr key={i}>
              <td className="nowrap muted">{dayLong(r.date)}</td>
              <td>{r.description}</td>
              <td className={`num nowrap${r.amount > 0 ? " credit" : ""}`}>{signedMoney(r.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > PREVIEW_ROWS && (
        <p className="fine-print">
          Showing {PREVIEW_ROWS} of {rows.length} transactions.
        </p>
      )}
      <div className="actions">
        <button type="button" className="cta small" disabled={pending} onClick={save}>
          {pending ? "Saving…" : "Looks right, save these"}
        </button>
        <button type="button" className="secondary small" disabled={pending} onClick={onCancel}>
          Cancel
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
