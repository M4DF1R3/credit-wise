import type { CategoryTotal } from "@/lib/insights/dashboard";

const SHOWN = 6;
/** Gap between slices, in percent of the ring. */
const GAP = 0.8;

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

/** Spend by category as a ring, with every category's amount and share written beside it. */
export default function SpendingBreakdown({ categories, total }: { categories: readonly CategoryTotal[]; total: number }) {
  if (categories.length === 0) return <p className="muted">Nothing spent this month.</p>;

  const rest = categories.slice(SHOWN);
  const slices = categories.slice(0, SHOWN).map((c) => ({ id: c.id, name: c.name, spend: c.spend }));
  if (rest.length > 0) {
    slices.push({
      id: "rest",
      name: `${rest.length} more ${rest.length === 1 ? "category" : "categories"}`,
      spend: rest.reduce((s, c) => s + c.spend, 0),
    });
  }
  const sum = slices.reduce((s, c) => s + c.spend, 0);
  // Categories refunded by more than was spent in them have no slice, but do lower the total.
  const refunded = Math.round((sum - total) * 100) / 100;
  const rows = slices.map((c, i) => {
    const share = (c.spend / sum) * 100;
    const start = slices.slice(0, i).reduce((s, p) => s + (p.spend / sum) * 100, 0);
    return { ...c, share, start, color: c.id === "rest" ? "slice-rest" : `slice-${i}` };
  });

  return (
    <div className="breakdown">
      <div className="donut">
        <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
          {rows.map((c) => (
            <circle
              key={c.id}
              className={c.color}
              cx="50"
              cy="50"
              r="42"
              pathLength={100}
              strokeDasharray={`${rows.length > 1 ? Math.max(c.share - GAP, 0.3) : 100} 100`}
              strokeDashoffset={-c.start}
            >
              <title>{`${c.name}: ${money.format(c.spend)}`}</title>
            </circle>
          ))}
        </svg>
        <p>
          <span>Total spent</span>
          <strong>{money.format(total)}</strong>
        </p>
      </div>
      <ul className="breakdown-list">
        {rows.map((c) => (
          <li key={c.id}>
            <i className={`legend-dot ${c.color}`} aria-hidden="true" />
            <span className="breakdown-name">
              {c.name}
              <span className="muted">{money.format(c.spend)}</span>
            </span>
            <span className="num">{c.share < 1 ? "<1" : Math.round(c.share)}%</span>
          </li>
        ))}
      </ul>
      {refunded > 0 && (
        <p className="muted small-text">
          The total is {money.format(refunded)} lower than these categories because of refunds in others.
        </p>
      )}
    </div>
  );
}
