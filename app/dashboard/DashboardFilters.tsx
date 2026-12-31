"use client";

import { useRouter } from "next/navigation";
import { useCardSwitch } from "./CardViews";

/**
 * Card picker for the dashboard. Changing it switches to that card in
 * place when its view is loaded, and otherwise loads the page for that card with
 * the other params (month, or view + year) kept.
 */
export default function DashboardFilters({
  params,
  cardId,
  cards,
}: {
  params: Readonly<Record<string, string>>;
  cardId: string | null;
  cards: readonly { id: string; label: string }[];
}) {
  const router = useRouter();
  const show = useCardSwitch();
  return (
    <form action="/dashboard" method="get" className="dash-filter">
      {Object.entries(params).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="visually-hidden" htmlFor="dash-card">
        Card
      </label>
      <select
        id="dash-card"
        name="card"
        className="field"
        value={cardId ?? ""}
        onChange={(e) => {
          if (show(e.target.value || null)) return;
          const p = new URLSearchParams(params);
          if (e.target.value) p.set("card", e.target.value);
          router.push(`/dashboard?${p}`);
        }}
      >
        <option value="">All cards</option>
        {cards.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="secondary small">
          Show
        </button>
      </noscript>
    </form>
  );
}
