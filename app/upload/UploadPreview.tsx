"use client";

import { useId, useRef, useState } from "react";
import { decodeCsvBytes } from "@/lib/parsers/csv";
import { adapters, parseStatement, type StatementParseResult } from "@/lib/parsers/registry";

/** Statement CSVs are small; anything bigger is almost certainly the wrong file. */
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const PREVIEW_LIMIT = 200;

type State =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  | { kind: "parsed"; fileName: string; result: Extract<StatementParseResult, { ok: true }> };

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
const dateFmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const fmtDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00Z`));

function isCsv(file: File): boolean {
  return /\.csv$/i.test(file.name) || file.type === "text/csv";
}

export default function UploadPreview() {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  async function handleFile(file: File | undefined) {
    // Clear the input so the browser drops its reference to the file.
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;

    if (!isCsv(file)) {
      setState({ kind: "error", message: "That isn't a CSV file. Export your transactions as CSV from your bank's website." });
      return;
    }
    if (file.size === 0) {
      setState({ kind: "error", message: "That file is empty." });
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setState({ kind: "error", message: "That file is larger than 2 MB. Try exporting a shorter date range." });
      return;
    }

    try {
      // Parsed in this browser tab only. The file is never uploaded or stored.
      const { text } = decodeCsvBytes(new Uint8Array(await file.arrayBuffer()));
      const result = parseStatement(text);
      if (!result.ok) {
        setState({ kind: "error", message: result.error });
      } else if (result.transactions.length === 0) {
        setState({ kind: "error", message: "We recognized the file but found no credit card transactions in it." });
      } else {
        setState({ kind: "parsed", fileName: file.name, result });
      }
    } catch {
      setState({ kind: "error", message: "We couldn't read that file." });
    }
  }

  const reset = () => setState({ kind: "idle" });

  if (state.kind === "parsed") {
    return <Preview fileName={state.fileName} result={state.result} onReset={reset} />;
  }

  return (
    <section aria-label="Choose a file">
      <label
        htmlFor={inputId}
        className={`dropzone${dragging ? " dropzone-active" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFile(e.dataTransfer.files[0]);
        }}
      >
        <strong>Drop a CSV file here</strong>
        <span>or click to choose one · up to 2 MB</span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept=".csv,text/csv"
          className="visually-hidden"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
      </label>

      {state.kind === "error" && (
        <p className="notice notice-error" role="alert">
          {state.message}
        </p>
      )}

      <p className="fine-print">
        Supported banks: {adapters.map((a) => a.name).join(", ")}. More coming soon. Your file is read in your browser
        and is never uploaded or stored.
      </p>
    </section>
  );
}

function Preview({
  fileName,
  result,
  onReset,
}: {
  fileName: string;
  result: Extract<StatementParseResult, { ok: true }>;
  onReset: () => void;
}) {
  const { transactions, skipped, bank } = result;
  const spend = transactions.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const credits = transactions.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
  const dates = transactions.map((t) => t.date).sort();
  const cards = [...new Set(transactions.map((t) => t.cardLast4).filter(Boolean))];
  const shown = transactions.slice(0, PREVIEW_LIMIT);

  return (
    <section aria-label="Preview" className="preview">
      <div className="summary">
        <div>
          <span className="summary-label">File</span>
          <span className="summary-value">{fileName}</span>
        </div>
        <div>
          <span className="summary-label">Bank</span>
          <span className="summary-value">{bank.name}</span>
        </div>
        <div>
          <span className="summary-label">Cards</span>
          <span className="summary-value">{cards.length ? cards.map((c) => `••••\u00a0${c}`).join(", ") : "—"}</span>
        </div>
        <div>
          <span className="summary-label">Dates</span>
          <span className="summary-value">
            {fmtDate(dates[0])} – {fmtDate(dates[dates.length - 1])}
          </span>
        </div>
        <div>
          <span className="summary-label">Transactions</span>
          <span className="summary-value">{transactions.length}</span>
        </div>
        <div>
          <span className="summary-label">Spending</span>
          <span className="summary-value">{money.format(spend)}</span>
        </div>
        <div>
          <span className="summary-label">Payments &amp; refunds</span>
          <span className="summary-value">{money.format(credits)}</span>
        </div>
      </div>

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

      <div className="table-wrap">
        <table className="tx-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Description</th>
              <th scope="col">Card</th>
              <th scope="col" className="num">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((t, i) => (
              <tr key={i}>
                <td className="nowrap">{fmtDate(t.date)}</td>
                <td>{t.description}</td>
                <td className="nowrap">{t.cardLast4 ? `••••\u00a0${t.cardLast4}` : ""}</td>
                <td className={`num nowrap${t.amount < 0 ? " credit" : ""}`}>{money.format(t.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {transactions.length > PREVIEW_LIMIT && (
        <p className="fine-print">
          Showing the first {PREVIEW_LIMIT} of {transactions.length} transactions.
        </p>
      )}

      <div className="actions">
        <button type="button" className="cta" disabled title="Saving arrives once sign-in and the database are in place">
          Looks right, save these <span className="soon">coming soon</span>
        </button>
        <button type="button" className="secondary" onClick={onReset}>
          Choose a different file
        </button>
      </div>
      <p className="fine-print">
        Nothing has been saved. When you confirm, only the transactions above are kept, encrypted. The CSV file itself
        is never stored.
      </p>
    </section>
  );
}
