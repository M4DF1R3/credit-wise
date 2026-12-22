"use client";

import { useState, useTransition } from "react";
import { removeAccountTransaction, removeBalance } from "../actions";

/** "Delete", then "Delete? Yes / No", for one saved balance or transaction. */
export default function DeleteEntry({
  what,
  label,
  accountId,
  entryId,
}: {
  what: "balance" | "transaction";
  label: string;
  accountId: string;
  entryId: string;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(null);
    startTransition(async () => {
      const result = await (what === "balance" ? removeBalance(accountId, entryId) : removeAccountTransaction(entryId));
      if (!result.ok) setError(result.error);
    });
  }

  if (!asking) {
    return (
      <button
        type="button"
        className="link-button danger small-text"
        aria-label={`Delete ${what}: ${label}`}
        onClick={() => setAsking(true)}
      >
        Delete
      </button>
    );
  }
  return (
    <span className="confirm-delete">
      {error ? <span className="error" role="alert">{error}</span> : "Delete?"}
      <button type="button" className="link-button danger" disabled={pending} onClick={remove}>
        {pending ? "Deleting…" : "Yes"}
      </button>
      <button type="button" className="link-button" disabled={pending} onClick={() => setAsking(false)}>
        No
      </button>
    </span>
  );
}
