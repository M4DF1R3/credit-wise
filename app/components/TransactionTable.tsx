"use client";

import { useState, useTransition } from "react";
import { changeCategory, changeNote, deleteTransaction } from "@/app/transactions/actions";
import { CATEGORIES, categoryName } from "@/lib/categorize/categories";
import { useTransactionEdits } from "./transactionEdits";
import { useTransactionSearch } from "./TransactionSearch";
import { canChangeCategory, type SavedTransaction } from "@/lib/transactions/types";

const MAX_NOTE = 500;

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
const dateFmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

const KIND_LABEL: Record<string, string> = {
  payment: "Payment",
  reward: "Cash back / rewards",
};

type Status = { kind: "ok" | "error"; message: string } | null;

/**
 * Saved transactions with a category picker on each purchase and refund.
 * A change applies to every transaction from the same merchant, now and in
 * future uploads.
 */
export default function TransactionTable({
  transactions,
  showCard = false,
  limit,
  searchable = false,
}: {
  transactions: readonly SavedTransaction[];
  /** Add a Card column (the dashboard's All cards view). */
  showCard?: boolean;
  /** Show at most this many rows until the user searches. */
  limit?: number;
  /** Filter by the search box in the top bar. */
  searchable?: boolean;
}) {
  const [rows, setRows] = useState(transactions);
  // Reloaded data replaces the local copy (React's pattern for adjusting state to a new prop).
  const [loaded, setLoaded] = useState(transactions);
  if (loaded !== transactions) {
    setLoaded(transactions);
    setRows(transactions);
  }
  const query = useTransactionSearch(searchable);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [, startTransition] = useTransition();
  const edits = useTransactionEdits();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function remove(row: SavedTransaction) {
    setDeletingId(row.id);
    setStatus(null);
    startTransition(async () => {
      try {
        const result = await deleteTransaction({ transactionId: row.id });
        if (!result.ok) {
          setStatus({ kind: "error", message: result.error });
          return;
        }
        setRows((prev) => prev.filter((r) => r.id !== row.id));
        setStatus({ kind: "ok", message: `Deleted ${row.description}.` });
        edits.remove(row.id);
      } catch {
        setStatus({ kind: "error", message: "We couldn't reach the server. Check your connection and try again." });
      } finally {
        setDeletingId(null);
        setConfirmingId(null);
      }
    });
  }

  function startNote(row: SavedTransaction) {
    setEditingId(row.id);
    setDraft(row.note ?? "");
    setStatus(null);
  }

  function saveNoteFor(row: SavedTransaction) {
    setSavingNote(true);
    startTransition(async () => {
      try {
        const result = await changeNote({ transactionId: row.id, note: draft });
        if (!result.ok) {
          setStatus({ kind: "error", message: result.error });
          return;
        }
        setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, note: result.note } : r)));
        setEditingId(null);
        setStatus({ kind: "ok", message: result.note ? "Note saved. Only you can read it." : "Note removed." });
        edits.update(new Set([row.id]), { note: result.note });
      } catch {
        setStatus({ kind: "error", message: "We couldn't reach the server. Check your connection and try again." });
      } finally {
        setSavingNote(false);
      }
    });
  }

  function change(row: SavedTransaction, categoryId: string) {
    if (categoryId === row.categoryId) return;
    const previous = row.categoryId;
    const revert = () => setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, categoryId: previous } : r)));
    setStatus(null);
    setPendingId(row.id);
    // Show the new category right away; put the old one back if saving fails.
    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, categoryId } : r)));
    startTransition(async () => {
      try {
        const result = await changeCategory({ transactionId: row.id, categoryId });
        if (!result.ok) {
          revert();
          setStatus({ kind: "error", message: result.error });
          return;
        }
        const updated = new Set([...result.updatedIds, row.id]);
        setRows((prev) => prev.map((r) => (updated.has(r.id) ? { ...r, categoryId: result.categoryId } : r)));
        // The dashboard's charts and other months follow.
        edits.update(updated, { categoryId: result.categoryId });
        const others = result.updatedIds.filter((id) => id !== row.id).length;
        const name = categoryName(result.categoryId);
        setStatus({
          kind: "ok",
          message: result.merchantWide
            ? `Moved to ${name}${others > 0 ? `, along with ${others} other ${others === 1 ? "transaction" : "transactions"} from this merchant` : ""}. Future uploads from this merchant will use ${name} too.`
            : `Moved to ${name}.`,
        });
      } catch {
        revert();
        setStatus({ kind: "error", message: "We couldn't reach the server. Check your connection and try again." });
      } finally {
        setPendingId(null);
      }
    });
  }

  const shown = query
    ? rows.filter((t) =>
        [t.description, t.note, showCard ? t.card : null, KIND_LABEL[t.kind] ?? categoryName(t.categoryId), money.format(t.amount)].some((text) =>
          text?.toLowerCase().includes(query),
        ),
      )
    : rows.slice(0, limit);

  return (
    <>
      {searchable && (
        <p className={query ? "search-count" : "visually-hidden"} role="status">
          {query && `${shown.length} ${shown.length === 1 ? "transaction matches" : "transactions match"} your search.`}
        </p>
      )}
      <p className={status?.kind === "error" ? "notice notice-error" : "fine-print"} role="status" aria-live="polite">
        {status?.message ?? "Wrong category? Change it and we'll use your choice for that merchant from now on."}
      </p>
      <div className="table-wrap">
        <table className="tx-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Description</th>
              {showCard && <th scope="col">Card</th>}
              <th scope="col">Category</th>
              <th scope="col" className="num">
                Amount
              </th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.id}>
                <td className="nowrap">{dateFmt.format(new Date(`${t.date}T00:00:00Z`))}</td>
                <td className="tx-desc">
                  <div>{t.description}</div>
                  {editingId === t.id ? (
                    <form
                      className="note-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveNoteFor(t);
                      }}
                    >
                      <label className="visually-hidden" htmlFor={`note-${t.id}`}>
                        Note for {t.description}
                      </label>
                      <textarea
                        id={`note-${t.id}`}
                        className="field note-input"
                        rows={2}
                        maxLength={MAX_NOTE}
                        value={draft}
                        autoFocus
                        placeholder="Add a private note"
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setEditingId(null);
                        }}
                      />
                      <div className="note-actions">
                        <button type="submit" className="secondary small" disabled={savingNote}>
                          {savingNote ? "Saving…" : "Save note"}
                        </button>
                        <button type="button" className="link-button" onClick={() => setEditingId(null)} disabled={savingNote}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      {t.note && <p className="tx-note">{t.note}</p>}
                      <button
                        type="button"
                        className="link-button note-toggle"
                        onClick={() => startNote(t)}
                        aria-label={`${t.note ? "Edit note" : "Add a note"} for ${t.description}`}
                      >
                        {t.note ? "Edit note" : "Add note"}
                      </button>
                    </>
                  )}
                </td>
                {showCard && <td className="nowrap muted">{t.card ?? ""}</td>}
                <td className="nowrap">
                  {canChangeCategory(t.kind) ? (
                    <select
                      className={`field field-category${t.categoryId === null ? " field-uncategorized" : ""}`}
                      aria-label={`Category for ${t.description}`}
                      value={t.categoryId ?? ""}
                      disabled={pendingId !== null}
                      aria-busy={pendingId === t.id}
                      onChange={(e) => change(t, e.target.value)}
                    >
                      {t.categoryId === null && <option value="">Uncategorized</option>}
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    (KIND_LABEL[t.kind] ?? categoryName(t.categoryId))
                  )}
                </td>
                <td className={`num nowrap${t.amount < 0 ? " credit" : ""}`}>{money.format(t.amount)}</td>
                <td className="nowrap tx-actions">
                  {confirmingId === t.id ? (
                    <span className="confirm-delete" role="group" aria-label={`Delete ${t.description}?`}>
                      <span>Delete?</span>
                      <button
                        type="button"
                        className="link-button danger"
                        onClick={() => remove(t)}
                        disabled={deletingId !== null}
                        autoFocus
                      >
                        {deletingId === t.id ? "Deleting…" : "Yes"}
                      </button>
                      <button type="button" className="link-button" onClick={() => setConfirmingId(null)} disabled={deletingId !== null}>
                        No
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="link-button danger"
                      onClick={() => setConfirmingId(t.id)}
                      aria-label={`Delete ${t.description}`}
                    >
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
