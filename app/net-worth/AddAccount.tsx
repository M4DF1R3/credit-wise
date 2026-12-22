"use client";

import { useState, useTransition } from "react";
import { parseAmount } from "@/lib/parsers/normalize";
import { addAccount } from "./actions";
import { BalanceFields, DetailFields, type BalanceInput, type Details } from "./fields";

/** "+ Add an account", opening into a form. Starts open for a user with no accounts. */
export default function AddAccount({ today, first }: { today: string; first: boolean }) {
  const emptyDetails: Details = { name: "", kind: "" };
  const emptyBalance: BalanceInput = { balance: "", date: today };
  const [open, setOpen] = useState(first);
  const [details, setDetails] = useState(emptyDetails);
  const [balance, setBalance] = useState(emptyBalance);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await addAccount(details, { date: balance.date, balance: parseAmount(balance.balance) });
      if (!result.ok) return setError(result.error);
      setDetails(emptyDetails);
      setBalance(emptyBalance);
      setOpen(false);
    });
  }

  if (!open) {
    return (
      <div>
        <button type="button" className="secondary" onClick={() => setOpen(true)}>
          + Add an account
        </button>
      </div>
    );
  }
  return (
    <form
      className="card-picker"
      aria-label="Add an account"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <span className="summary-label">Add an account</span>
      <div className="add-card-fields">
        <DetailFields value={details} onChange={setDetails} />
        <BalanceFields value={balance} onChange={setBalance} debt={details.kind === "debt"} />
      </div>
      <div className="add-card-actions">
        <button type="submit" className="secondary small" disabled={pending}>
          {pending ? "Saving…" : "Add account"}
        </button>
        <button type="button" className="link-button" disabled={pending} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="fine-print">
        Names and balances are encrypted. Don&apos;t include your account number. Your credit cards don&apos;t go here:
        paying a card bill lowers your net worth when the payment leaves your bank account.
      </p>
    </form>
  );
}
