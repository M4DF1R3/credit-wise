"use client";

import { useId, useState } from "react";
import { cardLabel, type IssuerId, type UserCard } from "@/lib/cards";
import { addCard } from "@/app/cards/actions";
import CardForm from "@/app/components/CardForm";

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
        <CardForm
          initial={{ issuer: draft.issuer, network: draft.issuer === "amex" ? "amex" : "", last4: draft.last4 }}
          submitLabel="Save card"
          onSubmit={addCard}
          onCancel={cards.length > 0 ? () => setAdding(false) : undefined}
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
