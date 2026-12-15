"use client";

import { useId, useState, useTransition } from "react";
import { ISSUERS, NETWORKS, cardLabel, type IssuerId, type NetworkId, type UserCard } from "@/lib/cards";
import { addCard } from "./actions";

const ADD_NEW = "__add__";

type Props = {
  cards: readonly UserCard[];
  value: string | null;
  onChange(cardId: string | null): void;
  /** Called with a card the user just saved, so every picker on the page sees it. */
  onCardAdded(card: UserCard): void;
  /** Prefill for the "add a new card" form, from what the statement says. */
  draft: { issuer: IssuerId | ""; last4: string };
  /** e.g. "Card for •••• 0001 (12 transactions)" when a file holds several cards. */
  label: string;
};

/**
 * One list of the user's cards ("TD Visa •••• 1234"), with "Add a new card…"
 * at the end. Only issuer, network and last 4 digits are ever asked for.
 */
export default function CardPicker({ cards, value, onChange, onCardAdded, draft, label }: Props) {
  const selectId = useId();
  const [adding, setAdding] = useState(cards.length === 0);

  return (
    <div className="card-picker">
      <label htmlFor={selectId} className="summary-label">
        {label}
      </label>
      <select
        id={selectId}
        className="field"
        value={adding ? ADD_NEW : (value ?? "")}
        onChange={(e) => {
          if (e.target.value === ADD_NEW) {
            setAdding(true);
            onChange(null);
          } else {
            setAdding(false);
            onChange(e.target.value || null);
          }
        }}
      >
        {!adding && value === null && <option value="">Choose a card…</option>}
        {cards.map((c) => (
          <option key={c.id} value={c.id}>
            {cardLabel(c)}
          </option>
        ))}
        <option value={ADD_NEW}>+ Add a new card…</option>
      </select>

      {adding && (
        <AddCardForm
          draft={draft}
          canCancel={cards.length > 0}
          onCancel={() => setAdding(false)}
          onSaved={(card) => {
            onCardAdded(card);
            onChange(card.id);
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}

function AddCardForm({
  draft,
  canCancel,
  onCancel,
  onSaved,
}: {
  draft: Props["draft"];
  canCancel: boolean;
  onCancel(): void;
  onSaved(card: UserCard): void;
}) {
  const ids = { issuer: useId(), network: useId(), last4: useId() };
  const [issuer, setIssuer] = useState<IssuerId | "">(draft.issuer);
  const [network, setNetwork] = useState<NetworkId | "">(draft.issuer === "amex" ? "amex" : "");
  const [last4, setLast4] = useState(draft.last4);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await addCard({ issuer, network, last4 });
      if (result.ok) onSaved(result.card);
      else setError(result.error);
    });
  }

  return (
    // Not a <form>: the picker can sit inside other forms later. Enter in the
    // last-4 box saves.
    <div className="add-card" role="group" aria-label="Add a new card">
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
          {pending ? "Saving…" : "Save card"}
        </button>
        {canCancel && (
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
