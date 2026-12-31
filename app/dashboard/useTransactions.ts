"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TransactionEdits } from "@/app/components/transactionEdits";
import type { InsightTransaction } from "@/lib/transactions/insights";

/** Transactions by calendar year, newest first. Years not loaded yet are missing. */
export type Years = Readonly<Record<string, readonly InsightTransaction[]>>;

async function fetchYear(year: string): Promise<InsightTransaction[]> {
  // "manual": an expired session redirects to the landing page, which isn't an answer.
  const response = await fetch(`/dashboard/rows?year=${year}`, { redirect: "manual", cache: "no-store" });
  if (!response.ok) throw new Error(`Loading ${year} failed`);
  return response.json();
}

/**
 * Our rows for each page the server sent. Leaving the dashboard and coming back
 * with the back button shows the page from before, and this has the edits since.
 */
const kept = new WeakMap<Years, Years>();

/**
 * The transactions the dashboard has in the browser: the years the server sent
 * with the page, plus others fetched as they're needed. Kept in memory only, never
 * in browser storage: they're decrypted.
 */
export function useTransactions(initial: Years) {
  const [years, setYears] = useState(() => kept.get(initial) ?? initial);
  const [failed, setFailed] = useState<readonly string[]>([]);
  // Years asked for once already. A year stays in the browser, so it's never asked for again.
  const requested = useRef(new Set<string>());
  const editCount = useRef(0);

  // The server sent the page again: its rows replace ours (React's pattern for adjusting state to a new prop).
  const [received, setReceived] = useState(initial);
  if (received !== initial) {
    setReceived(initial);
    setYears((prev) => ({ ...prev, ...initial }));
  }
  useEffect(() => {
    kept.set(initial, years);
  }, [initial, years]);

  const load = useCallback(async (year: string) => {
    if (requested.current.has(year)) return;
    requested.current.add(year);
    try {
      let rows: InsightTransaction[];
      let editsBefore: number;
      do {
        editsBefore = editCount.current;
        rows = await fetchYear(year).catch(() => fetchYear(year));
        // Rows read before an edit was saved would bring the old value back, so read them again.
      } while (editsBefore !== editCount.current);
      setYears((prev) => ({ ...prev, [year]: rows }));
    } catch {
      setFailed((prev) => [...prev, year]);
    }
  }, []);

  const edits = useMemo<TransactionEdits>(() => {
    const apply = (edit: (rows: readonly InsightTransaction[]) => readonly InsightTransaction[]) => {
      editCount.current += 1;
      setYears((prev) => Object.fromEntries(Object.entries(prev).map(([year, rows]) => [year, edit(rows)])));
    };
    return {
      update: (ids, change) => apply((rows) => (rows.some((r) => ids.has(r.id)) ? rows.map((r) => (ids.has(r.id) ? { ...r, ...change } : r)) : rows)),
      remove: (id) => apply((rows) => (rows.some((r) => r.id === id) ? rows.filter((r) => r.id !== id) : rows)),
    };
  }, []);

  return { years, failed, load, edits };
}

/** Load the years the view needs and, once those are in, the ones it's likely to need next. */
export function useLoadYears(
  { years, failed, load }: Pick<ReturnType<typeof useTransactions>, "years" | "failed" | "load">,
  needed: readonly string[],
  preload: readonly string[],
) {
  const missing = (list: readonly string[]) => list.filter((y) => !years[y] && !failed.includes(y));
  const next = (missing(needed).length > 0 ? missing(needed) : missing(preload)).join();
  useEffect(() => {
    if (next) next.split(",").forEach((year) => void load(year));
  }, [next, load]);
}
