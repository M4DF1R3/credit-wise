"use client";

import { useRouter } from "next/navigation";

/** Card picker for the dashboard. Changing it reloads the page for that card; the month stays. */
export default function DashboardFilters({
  month,
  cardId,
  cards,
}: {
  month: string;
  cardId: string | null;
  cards: readonly { id: string; label: string }[];
}) {
  const router = useRouter();
  return (
    <form action="/dashboard" method="get" className="dash-filter">
      <input type="hidden" name="month" value={month} />
      <label className="visually-hidden" htmlFor="dash-card">
        Card
      </label>
      <select
        id="dash-card"
        name="card"
        className="field"
        defaultValue={cardId ?? ""}
        onChange={(e) => {
          const p = new URLSearchParams({ month });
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
