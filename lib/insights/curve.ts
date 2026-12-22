/**
 * Geometry for the dashboard's line charts. Pure functions: the chart itself is
 * server-rendered SVG (`app/dashboard/SpendChart.tsx`), no chart library.
 */

export type Point = { x: number; y: number };

const r = (n: number) => Math.round(n * 100) / 100;

/** Clean axis values from 0 to at least `max`, in about four steps: 1,732 → 0, 500, 1000, 1500, 2000. */
export function niceTicks(max: number): number[] {
  const top = Math.max(max, 4);
  const rough = top / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power;
  const count = Math.ceil(top / step);
  return Array.from({ length: count + 1 }, (_, i) => r(i * step));
}

/**
 * An SVG path through every point as a smooth curve that never overshoots: it
 * stays between neighbouring values, so it can't dip below $0 or invent a peak
 * (monotone cubic interpolation, Fritsch–Carlson). Points must be in x order.
 */
export function smoothPath(points: readonly Point[]): string {
  if (points.length === 0) return "";
  const start = `M${r(points[0].x)},${r(points[0].y)}`;
  if (points.length === 1) return start;

  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === points.length - 1) return slopes[i - 1];
    const [a, b] = [slopes[i - 1], slopes[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });

  return points.slice(1).reduce((path, p, i) => {
    const from = points[i];
    const third = (p.x - from.x) / 3;
    const c1 = `${r(from.x + third)},${r(from.y + tangents[i] * third)}`;
    const c2 = `${r(p.x - third)},${r(p.y - tangents[i + 1] * third)}`;
    return `${path} C${c1} ${c2} ${r(p.x)},${r(p.y)}`;
  }, start);
}

/**
 * Clean axis values around a range that doesn't have to start at zero (a
 * balance moving by a few hundred on tens of thousands): 50,120–51,480 →
 * 50000, 50500, 51000, 51500. A flat line gets some room above and below.
 */
export function rangeTicks(min: number, max: number): number[] {
  const pad = max > min ? 0 : Math.max(Math.abs(max) * 0.05, 1);
  const [low, high] = [min - pad, max + pad];
  const rough = (high - low) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power;
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, i) => r((first + i) * step));
}
