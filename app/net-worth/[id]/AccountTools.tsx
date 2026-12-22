"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { AccountKind } from "@/lib/networth/accounts";
import { parseAmount } from "@/lib/parsers/normalize";
import { editAccount, removeAccount, updateBalance } from "../actions";
import { BalanceFields, DetailFields, type BalanceInput, type Details } from "../fields";

type Mode = "idle" | "balance" | "edit" | "delete";

/** Update balance, Edit and Delete for one account. */
export default function AccountTools({
  id,
  name,
  kind,
  today,
}: {
  id: string;
  name: string;
  kind: AccountKind;
  today: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("idle");
  const [details, setDetails] = useState<Details>({ name, kind });
  const [balance, setBalance] = useState<BalanceInput>({ balance: "", date: today });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const debt = kind === "debt";

  function show(next: Mode) {
    setError(null);
    setDetails({ name, kind });
    setBalance({ balance: "", date: today });
    setMode(next);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result =
        mode === "balance"
          ? await updateBalance(id, { date: balance.date, balance: parseAmount(balance.balance) })
          : mode === "edit"
            ? await editAccount(id, details)
            : await removeAccount(id);
      if (!result.ok) return setError(result.error);
      if (mode === "delete") router.push("/net-worth");
      else setMode("idle");
    });
  }

  if (mode === "idle") {
    return (
      <div className="dash-controls">
        <button type="button" className="cta small" onClick={() => show("balance")}>
          {debt ? "Update amount owed" : "Update balance"}
        </button>
        <button type="button" className="secondary small" onClick={() => show("edit")}>
          Edit
        </button>
        <button type="button" className="secondary small" onClick={() => show("delete")}>
          Delete
        </button>
      </div>
    );
  }

  const labels = { balance: "Save balance", edit: "Save changes", delete: "Delete account" };
  return (
    <form
      className="card-picker"
      aria-label={labels[mode]}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {mode === "delete" ? (
        <p>Delete {name}, its balances and its transactions? It also disappears from past net worth. This can&apos;t be undone.</p>
      ) : (
        <div className="add-card-fields">
          {mode === "balance" ? (
            <BalanceFields value={balance} onChange={setBalance} debt={debt} />
          ) : (
            <DetailFields value={details} onChange={setDetails} />
          )}
        </div>
      )}
      <div className="add-card-actions">
        <button type="submit" className="secondary small" disabled={pending}>
          {pending ? "Saving…" : labels[mode]}
        </button>
        <button type="button" className="link-button" disabled={pending} onClick={() => show("idle")}>
          Cancel
        </button>
      </div>
      {mode === "balance" && (
        <p className="fine-print">
          Include everything up to and including that day. Only later transactions change it from there.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
