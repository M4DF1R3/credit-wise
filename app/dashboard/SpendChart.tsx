import { DashLink } from "./navigate";
import { niceTicks, smoothPath } from "@/lib/insights/curve";

export type ChartPoint = {
  key: string;
  /** Under the axis: "Jan". */
  label: string;
  /** null for a month that hasn't happened yet. */
  value: number | null;
  /** The same month in the comparison series. */
  compare?: number;
  /** In the tooltip, e.g. ["December 2026", "$1,204.10"]. */
  tip: readonly string[];
  /** The whole point in words, for screen readers. */
  description: string;
  href?: string;
  /** Tooltip shown without hovering. */
  current?: boolean;
  /** The month isn't over: drawn as a hollow dot. */
  partial?: boolean;
};

const axis = (n: number) => (n >= 1000 ? `$${Number((n / 1000).toFixed(2))}k` : `$${n}`);

/**
 * Spend over time as a smooth area line, with an optional dashed comparison:
 * another series (last year) or a flat average. SVG with HTML
 * dots, links and tooltips on top; hover and focus are plain CSS.
 */
export default function SpendChart({ points, average }: { points: readonly ChartPoint[]; average?: number }) {
  const values = points.flatMap((p) => [p.value ?? 0, p.compare ?? 0]);
  const ticks = niceTicks(Math.max(...values, average ?? 0));
  const max = ticks[ticks.length - 1];
  const height = (n: number) => (Math.max(n, 0) / max) * 100;
  const at = (i: number, n: number) => ({ x: ((i + 0.5) / points.length) * 100, y: 100 - height(n) });

  const line = points.flatMap((p, i) => (p.value === null ? [] : [at(i, p.value)]));
  const compare = points.flatMap((p, i) => (p.compare === undefined ? [] : [at(i, p.compare)]));
  const path = smoothPath(line);
  const area = line.length > 1 ? `${path} L${line[line.length - 1].x},100 L${line[0].x},100 Z` : "";

  return (
    <div className="chart">
      <div className="chart-plot">
        {ticks.map((t) => (
          <div key={t} className="chart-tick" style={{ bottom: `${height(t)}%` }} aria-hidden="true">
            <span>{axis(t)}</span>
          </div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="chart-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className="chart-area-top" />
              <stop offset="100%" className="chart-area-bottom" />
            </linearGradient>
          </defs>
          {area && <path d={area} fill="url(#chart-area)" />}
          {average !== undefined && average > 0 && (
            <path className="chart-compare" d={`M0,${100 - height(average)} L100,${100 - height(average)}`} />
          )}
          {compare.length > 1 && <path className="chart-compare" d={smoothPath(compare)} />}
          <path className="chart-line" d={path} />
        </svg>
        <ul className="chart-points">
          {points.map((p) => {
            const inner = p.value !== null && (
              <>
                <span className="chart-guide" style={{ height: `${height(p.value)}%` }} />
                <span className={`chart-dot${p.partial ? " partial" : ""}`} style={{ bottom: `${height(p.value)}%` }} />
                <span className="chart-tip" style={{ bottom: `${height(p.value)}%` }} aria-hidden="true">
                  {p.tip.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </span>
              </>
            );
            const cls = `chart-point${p.current ? " current" : ""}`;
            return (
              <li key={p.key}>
                {p.href ? (
                  <DashLink href={p.href} className={cls} aria-label={p.description} aria-current={p.current ? "true" : undefined}>
                    {inner}
                  </DashLink>
                ) : (
                  <span className={cls} role="img" aria-label={p.description}>
                    {inner}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="chart-labels" aria-hidden="true">
        {points.map((p) => (
          <span key={p.key}>{p.label}</span>
        ))}
      </div>
    </div>
  );
}
