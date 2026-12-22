import { rangeTicks, smoothPath } from "@/lib/insights/curve";
import { dayLong, dayShort, money } from "@/lib/networth/format";

const MAX_LABELS = 8;

function axis(n: number): string {
  const size = Math.abs(n);
  return `${n < 0 ? "−" : ""}$${size >= 1000 ? `${Number((size / 1000).toFixed(2))}k` : size}`;
}

/**
 * Net worth over time. Styled like the spend chart, but the axis fits the
 * values instead of starting at $0 (so small changes show, and it can go
 * negative); that's why the area under the line isn't filled.
 */
export default function NetWorthChart({ points }: { points: readonly { date: string; total: number }[] }) {
  const totals = points.map((p) => p.total);
  const ticks = rangeTicks(Math.min(...totals), Math.max(...totals));
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const height = (n: number) => ((n - low) / (high - low)) * 100;
  const last = points.length - 1;
  const every = Math.ceil(points.length / MAX_LABELS);

  return (
    <div className="chart">
      <div className="chart-plot">
        {ticks.map((t) => (
          <div key={t} className="chart-tick" style={{ bottom: `${height(t)}%` }} aria-hidden="true">
            <span>{axis(t)}</span>
          </div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path
            className="chart-line"
            d={smoothPath(points.map((p, i) => ({ x: ((i + 0.5) / points.length) * 100, y: 100 - height(p.total) })))}
          />
        </svg>
        <ul className="chart-points">
          {points.map((p, i) => (
            <li key={p.date}>
              <span
                className={`chart-point${i === last ? " current" : ""}`}
                role="img"
                aria-label={`${dayLong(p.date)}: ${money(p.total)}`}
              >
                <span className="chart-guide" style={{ height: `${height(p.total)}%` }} />
                <span className="chart-dot" style={{ bottom: `${height(p.total)}%` }} />
                <span className="chart-tip" style={{ bottom: `${height(p.total)}%` }} aria-hidden="true">
                  <span>{dayLong(p.date)}</span>
                  <span>{money(p.total)}</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="chart-labels" aria-hidden="true">
        {points.map((p, i) => (
          <span key={p.date} className="nowrap">
            {(last - i) % every === 0 && dayShort(p.date)}
          </span>
        ))}
      </div>
    </div>
  );
}
