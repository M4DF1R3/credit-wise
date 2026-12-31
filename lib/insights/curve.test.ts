import { describe, expect, it } from "vitest";
import { niceTicks, smoothPath, rangeTicks } from "./curve";

describe("niceTicks", () => {
  it("covers the maximum in clean steps from zero", () => {
    expect(niceTicks(1732)).toEqual([0, 500, 1000, 1500, 2000]);
    expect(niceTicks(4000)).toEqual([0, 1000, 2000, 3000, 4000]);
  });

  it("still gives an axis when nothing was spent", () => {
    expect(niceTicks(0)).toEqual([0, 1, 2, 3, 4]);
  });

  it("always reaches the maximum", () => {
    for (const max of [7, 99.99, 101, 2600, 12345, 987654]) {
      const ticks = niceTicks(max);
      expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeLessThanOrEqual(6);
    }
  });
});

describe("smoothPath", () => {
  it("handles no points and one point", () => {
    expect(smoothPath([])).toBe("");
    expect(smoothPath([{ x: 5, y: 10 }])).toBe("M5,10");
  });

  it("passes through every point", () => {
    const path = smoothPath([{ x: 0, y: 0 }, { x: 10, y: 50 }, { x: 20, y: 20 }]);
    expect(path.startsWith("M0,0 C")).toBe(true);
    expect(path).toContain(" 10,50 C");
    expect(path.endsWith(" 20,20")).toBe(true);
  });

  it("never overshoots the values it joins", () => {
    const ys = [100, 100, 0, 80, 5, 5, 90];
    const path = smoothPath(ys.map((y, i) => ({ x: i * 10, y })));
    const all = [...path.matchAll(/-?[\d.]+,(-?[\d.]+)/g)].map((m) => Number(m[1]));
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...all)).toBeLessThanOrEqual(100);
  });
});

describe("rangeTicks", () => {
  it("fits the range instead of starting at zero", () => {
    expect(rangeTicks(50_120, 51_480)).toEqual([50_000, 50_500, 51_000, 51_500]);
  });

  it("covers negative values and gives a flat line some room", () => {
    const negative = rangeTicks(-900, 400);
    expect(negative[0]).toBeLessThanOrEqual(-900);
    expect(negative).toContain(0);
    for (const flat of [0, 5000, -5000]) {
      const ticks = rangeTicks(flat, flat);
      expect(ticks[0]).toBeLessThan(flat);
      expect(ticks[ticks.length - 1]).toBeGreaterThan(flat);
    }
  });
});
