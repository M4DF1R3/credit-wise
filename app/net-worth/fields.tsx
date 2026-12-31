"use client";

import { useId } from "react";
import { ACCOUNT_KINDS, MAX_ACCOUNT_NAME, type AccountKind } from "@/lib/networth/accounts";

export type Details = { name: string; kind: AccountKind | "" };
/** As typed; parsed when the form is saved. */
export type BalanceInput = { balance: string; date: string };

export function DetailFields({ value, onChange }: { value: Details; onChange(next: Details): void }) {
  const id = useId();
  return (
    <>
      <label htmlFor={`${id}-name`}>
        <span className="summary-label">Name</span>
        <input
          id={`${id}-name`}
          className="field"
          autoComplete="off"
          maxLength={MAX_ACCOUNT_NAME}
          placeholder="TD chequing"
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </label>
      <label htmlFor={`${id}-kind`}>
        <span className="summary-label">Type</span>
        <select
          id={`${id}-kind`}
          className="field"
          value={value.kind}
          onChange={(e) => onChange({ ...value, kind: e.target.value as AccountKind | "" })}
        >
          <option value="">Choose…</option>
          {ACCOUNT_KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function BalanceFields({
  value,
  onChange,
  debt,
}: {
  value: BalanceInput;
  onChange(next: BalanceInput): void;
  debt: boolean;
}) {
  const id = useId();
  return (
    <>
      <label htmlFor={`${id}-balance`}>
        <span className="summary-label">{debt ? "Amount owed (CAD)" : "Value (CAD)"}</span>
        <input
          id={`${id}-balance`}
          className="field"
          inputMode="decimal"
          autoComplete="off"
          placeholder="1,250.00"
          value={value.balance}
          onChange={(e) => onChange({ ...value, balance: e.target.value })}
        />
      </label>
      <label htmlFor={`${id}-date`}>
        <span className="summary-label">At the end of</span>
        <input
          id={`${id}-date`}
          type="date"
          className="field"
          value={value.date}
          onChange={(e) => onChange({ ...value, date: e.target.value })}
        />
      </label>
    </>
  );
}
