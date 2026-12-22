"use client";

import { useState, useTransition } from "react";
import { cardLabel, sortCards, type UserCard } from "@/lib/cards";
import BankCard from "@/app/components/BankCard";
import CardForm from "@/app/components/CardForm";
import { addCard, deleteCard, updateCard } from "./actions";

/** What the list is doing: nothing, adding a card, or editing / confirming delete of one card. */
type Mode = { kind: "idle" } | { kind: "adding" } | { kind: "editing"; id: string } | { kind: "deleting"; id: string };

export default function CardsManager({ initialCards }: { initialCards: UserCard[] }) {
  const [cards, setCards] = useState(initialCards);
  const [mode, setMode] = useState<Mode>(initialCards.length === 0 ? { kind: "adding" } : { kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const idle = () => setMode({ kind: "idle" });

  function remove(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await deleteCard(id);
      if (result.ok) {
        setCards((prev) => prev.filter((c) => c.id !== id));
        idle();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <section aria-label="Your cards" className="cards">
      {cards.length === 0 && mode.kind !== "adding" && <p className="empty">No cards yet.</p>}

      {cards.length > 0 && (
        <ul className="card-grid">
          {cards.map((card) => (
            <li key={card.id} className="card-tile">
              {mode.kind === "editing" && mode.id === card.id ? (
                <CardForm
                  initial={card}
                  submitLabel="Save changes"
                  onSubmit={(values) => updateCard(card.id, values)}
                  onCancel={idle}
                  onSaved={(updated) => {
                    setCards((prev) => sortCards(prev.map((c) => (c.id === updated.id ? updated : c))));
                    idle();
                  }}
                />
              ) : (
                <>
                  <BankCard card={card} />
                  {mode.kind === "deleting" && mode.id === card.id ? (
                    <span className="card-row-actions">
                      <span className="muted">Delete this card and all its saved transactions? This can&apos;t be undone.</span>
                      <button type="button" className="link-button danger" disabled={pending} onClick={() => remove(card.id)}>
                        {pending ? "Deleting…" : "Delete"}
                      </button>
                      <button type="button" className="link-button" disabled={pending} onClick={idle}>
                        Keep it
                      </button>
                    </span>
                  ) : (
                    <span className="card-row-actions">
                      <button
                        type="button"
                        className="link-button"
                        aria-label={`Edit ${cardLabel(card)}`}
                        onClick={() => {
                          setError(null);
                          setMode({ kind: "editing", id: card.id });
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="link-button danger"
                        aria-label={`Delete ${cardLabel(card)}`}
                        onClick={() => {
                          setError(null);
                          setMode({ kind: "deleting", id: card.id });
                        }}
                      >
                        Delete
                      </button>
                    </span>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {mode.kind === "adding" ? (
        <div className="card-picker">
          <span className="summary-label">Add a card</span>
          <CardForm
            initial={{ issuer: "", network: "", last4: "" }}
            submitLabel="Add card"
            onSubmit={addCard}
            onCancel={cards.length > 0 ? idle : undefined}
            onSaved={(card) => {
              setCards((prev) => sortCards([...prev, card]));
              idle();
            }}
          />
        </div>
      ) : (
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setError(null);
              setMode({ kind: "adding" });
            }}
          >
            + Add a card
          </button>
        </div>
      )}
    </section>
  );
}
