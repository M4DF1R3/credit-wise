"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { changeCategory } from "@/app/transactions/actions";
import { CATEGORIES, categoryName } from "@/lib/categorize/categories";
import { canChangeCategory, type SavedTransaction } from "@/lib/transactions/types";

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
}: {
  transactions: readonly SavedTransaction[];
  /** Add a Card column (the dashboard's All cards view). */
  showCard?: boolean;
}) {
  const [rows, setRows] = useState(transactions);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [, startTransition] = useTransition();
  const router = useRouter();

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
        // Re-render server components (the dashboard's charts) with the new categories.
        router.refresh();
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

  return (
    <>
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
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id}>
                <td className="nowrap">{dateFmt.format(new Date(`${t.date}T00:00:00Z`))}</td>
                <td>{t.description}</td>
                {showCard && <td className="nowrap muted">{t.card ?? ""}</td>}
                <td className="nowrap">
                  {canChangeCategory(t.kind) ? (
                    <select
                      className="field field-category"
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
