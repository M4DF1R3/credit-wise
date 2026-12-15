"use client";

import { useId, useState, useTransition } from "react";
import { ISSUERS, NETWORKS, type IssuerId, type NetworkId, type UserCard } from "@/lib/cards";
import type { CardResult } from "@/app/cards/actions";

export type CardFormValues = { issuer: IssuerId | ""; network: NetworkId | ""; last4: string };

/**
 * Bank, card type and last 4 digits: the only things we ever ask about a
 * card. Used to add a card (upload picker, /cards) and to edit one (/cards).
 */
export default function CardForm({
  initial,
  submitLabel,
  onSubmit,
  onSaved,
  onCancel,
}: {
  initial: CardFormValues;
  submitLabel: string;
  onSubmit(values: CardFormValues): Promise<CardResult>;
  onSaved(card: UserCard): void;
  /** Shows a Cancel button when given. */
  onCancel?: () => void;
}) {
  const ids = { issuer: useId(), network: useId(), last4: useId() };
  const [issuer, setIssuer] = useState<IssuerId | "">(initial.issuer);
  const [network, setNetwork] = useState<NetworkId | "">(initial.network);
  const [last4, setLast4] = useState(initial.last4);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await onSubmit({ issuer, network, last4 });
      if (result.ok) onSaved(result.card);
      else setError(result.error);
    });
  }

  return (
    // Not a <form>: it can sit inside other forms. Enter in the last-4 box saves.
    <div className="add-card" role="group" aria-label={submitLabel}>
      <div className="add-card-fields">
        <label htmlFor={ids.issuer}>
          <span className="summary-label">Bank</span>
          <select
            id={ids.issuer}
            className="field"
            value={issuer}
            onChange={(e) => {
              const next = e.target.value as IssuerId | "";
              setIssuer(next);
              if (next === "amex") setNetwork("amex");
            }}
          >
            <option value="">Choose…</option>
            {ISSUERS.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={ids.network}>
          <span className="summary-label">Card type</span>
          <select
            id={ids.network}
            className="field"
            value={network}
            onChange={(e) => setNetwork(e.target.value as NetworkId | "")}
          >
            <option value="">Choose…</option>
            {NETWORKS.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={ids.last4}>
          <span className="summary-label">Last 4 digits</span>
          <input
            id={ids.last4}
            className="field field-last4"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            placeholder="1234"
            value={last4}
            // Digits only, and never more than 4: a full card number can't be typed or pasted in.
            onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              }
            }}
          />
        </label>
      </div>
      <div className="add-card-actions">
        <button type="button" className="secondary small" onClick={save} disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="link-button" onClick={onCancel} disabled={pending}>
            Cancel
          </button>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="fine-print">We only keep the bank, the card type and the last 4 digits. Never your full card number.</p>
    </div>
  );
}
