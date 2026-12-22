"use client";

import Link from "next/link";
import { useId, useMemo, useRef, useState, useTransition } from "react";
import { cardLabel, groupByCard, sortCards, suggestCard, type UserCard } from "@/lib/cards";
import { decodeCsvBytes } from "@/lib/parsers/csv";
import { adapters, parseStatement, type StatementParseResult } from "@/lib/parsers/registry";
import { saveStatement, type SaveResult } from "./actions";
import { Icon } from "@/app/components/Icon";
import TransactionTable from "@/app/components/TransactionTable";
import CardPicker from "./CardPicker";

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

export default function UploadPreview({
  signedIn,
  initialCards,
}: {
  signedIn: boolean;
  initialCards: UserCard[];
}) {
  const [cards, setCards] = useState(initialCards);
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
    return (
      <Preview
        fileName={state.fileName}
        result={state.result}
        onReset={reset}
        signedIn={signedIn}
        cards={cards}
        onCardAdded={(card) => setCards((prev) => sortCards([...prev, card]))}
      />
    );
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
        <span className="tile-icon tone-violet">
          <Icon name="upload" />
        </span>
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
  signedIn,
  cards,
  onCardAdded,
}: {
  fileName: string;
  result: Extract<StatementParseResult, { ok: true }>;
  onReset: () => void;
  signedIn: boolean;
  cards: readonly UserCard[];
  onCardAdded: (card: UserCard) => void;
}) {
  const { transactions, skipped, bank } = result;
  // One picker per card number in the file; a file without card numbers gets one picker.
  const groups = useMemo(() => groupByCard(transactions), [transactions]);
  const [chosen, setChosen] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(groups.map((g) => [g.key, suggestCard(cards, { bankId: bank.id, last4: g.last4 }).cardId])),
  );
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const cardFor = (last4: string | undefined) => {
    const id = chosen[last4 ?? ""];
    return id ? cardById.get(id) : undefined;
  };
  const allChosen = groups.every((g) => chosen[g.key]);
  const [saved, setSaved] = useState<SaveResult | null>(null);
  const [saving, startSaving] = useTransition();

  function save() {
    setSaved(null);
    startSaving(async () => {
      // Only the parsed rows are sent; the file itself never leaves this tab.
      const cardByLast4 = Object.fromEntries(
        Object.entries(chosen).filter((e): e is [string, string] => typeof e[1] === "string"),
      );
      try {
        setSaved(
          await saveStatement({
            bankId: bank.id,
            cardByLast4,
            transactions: transactions.map(({ date, amount, description, cardLast4 }) => ({
              date,
              amount,
              description,
              cardLast4,
            })),
          }),
        );
      } catch {
        setSaved({ ok: false, error: "We couldn't reach the server. Check your connection and try again." });
      }
    });
  }
  const spend = transactions.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const credits = transactions.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
  const dates = transactions.map((t) => t.date).sort();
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

      <div className="card-pickers">
        {signedIn ? (
          groups.map((g) => (
            <CardPicker
              key={g.key}
              cards={cards}
              value={chosen[g.key] ?? null}
              onChange={(id) => setChosen((prev) => ({ ...prev, [g.key]: id }))}
              onCardAdded={onCardAdded}
              draft={suggestCard(cards, { bankId: bank.id, last4: g.last4 }).draft}
              label={
                groups.length === 1
                  ? "Which card is this statement for?"
                  : g.last4
                    ? `Card ending ${g.last4} (${g.count} ${g.count === 1 ? "transaction" : "transactions"})`
                    : `Rows with no card number (${g.count})`
              }
            />
          ))
        ) : (
          <p className="notice">
            <Link href="/?next=/upload">Sign in</Link> to choose which of your cards this statement belongs to.
          </p>
        )}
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

      {!saved?.ok && (
        <>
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
                  <td className="nowrap">
                    {(() => {
                      const card = cardFor(t.cardLast4);
                      if (card) return cardLabel(card);
                      return t.cardLast4 ? `••••\u00a0${t.cardLast4}` : "";
                    })()}
                  </td>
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
        </>
      )}

      {saved?.ok ? (
        <SavedNotice result={saved} onReset={onReset} />
      ) : (
        <>
          <div className="actions">
            <button
              type="button"
              className="cta"
              disabled={!signedIn || !allChosen || saving}
              onClick={save}
            >
              {saving ? "Saving and categorizing…" : "Looks right, save these"}
            </button>
            <button type="button" className="secondary" onClick={onReset} disabled={saving}>
              Choose a different file
            </button>
          </div>
          {saved && !saved.ok && (
            <p className="notice notice-error" role="alert">
              {saved.error}
            </p>
          )}
          {!signedIn && (
            <p className="fine-print">
              <Link href="/?next=/upload">Sign in</Link> to save your transactions.
            </p>
          )}
          {signedIn && !allChosen && <p className="fine-print">Choose a card above before saving.</p>}
          {signedIn && (
            <p className="fine-print">
              <Link href="/cards">Manage your cards</Link>
            </p>
          )}
          <p className="fine-print">
            Nothing has been saved yet. When you confirm, only the transactions above are kept, with merchant names
            encrypted. The CSV file itself is never uploaded or stored. To categorize merchants we don&apos;t
            recognize, we send their names (and nothing else: no amounts, dates, card numbers or details about you) to
            Anthropic&apos;s Claude API.
          </p>
        </>
      )}
    </section>
  );
}

function SavedNotice({ result, onReset }: { result: Extract<SaveResult, { ok: true }>; onReset: () => void }) {
  const { inserted, duplicates, bySource, aiAvailable, saved } = result.summary;
  const categorized = bySource.override + bySource.cache + bySource.rule + bySource.ai + bySource.kind;
  return (
    <>
      <div className="notice notice-success" role="status">
        <p>
          <strong>
            Saved {inserted} {inserted === 1 ? "transaction" : "transactions"}.
          </strong>{" "}
          {duplicates > 0 &&
            `${duplicates} ${duplicates === 1 ? "was" : "were"} already saved from an earlier upload and skipped. `}
          {inserted > 0 && `${categorized} of ${inserted} categorized`}
          {inserted > 0 && bySource.ai > 0 && ` (${bySource.ai} by AI)`}
          {inserted > 0 && "."}
        </p>
        {bySource.none > 0 && (
          <p className="fine-print">
            {bySource.none} {bySource.none === 1 ? "transaction is" : "transactions are"} uncategorized
            {aiAvailable ? "." : " because AI categorization isn't set up on this server yet."}
          </p>
        )}
        <p>
          <Link href="/dashboard">Go to your dashboard</Link>
        </p>
      </div>
      {saved.length > 0 && <TransactionTable transactions={saved} />}
      {inserted > saved.length && (
        <p className="fine-print">
          Showing the first {saved.length} of {inserted} saved transactions.
        </p>
      )}
      <div className="actions">
        <button type="button" className="secondary" onClick={onReset}>
          Upload another statement
        </button>
      </div>
    </>
  );
}
