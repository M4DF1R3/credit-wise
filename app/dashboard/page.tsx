import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { loadCards } from "@/lib/cards-server";
import { groupPeriods } from "@/lib/insights/periods";
import { resolveView, yearsNeeded, yearsWithData, type ViewParams } from "@/lib/insights/view";
import { loadNetWorth } from "@/lib/networth/store";
import { createClient } from "@/lib/supabase/server";
import { loadMonthEnds, loadYear } from "@/lib/transactions/insights";
import Dashboard from "./Dashboard";
import NetWorthStrip from "./NetWorthStrip";
import NoTransactions from "./NoTransactions";

export const metadata: Metadata = { title: "Dashboard — Credit Wise" };

/**
 * The first load: which months have transactions, and only the years the opened
 * view is worked out from. `Dashboard` takes every switch from there.
 */
export default async function DashboardPage({ searchParams }: { searchParams: Promise<ViewParams> }) {
  const user = await requireUser();
  const params = await searchParams;
  const supabase = await createClient();
  const [cards, months, netWorth] = await Promise.all([
    loadCards(),
    loadMonthEnds(supabase),
    loadNetWorth(supabase, user.id),
  ]);
  const periods = groupPeriods(months);
  if (months.length === 0) return <NoTransactions firstName={user.name?.split(" ")[0]} />;

  const view = resolveView(params, cards.map((c) => c.id), periods);
  const years = await Promise.all(
    yearsNeeded(view, yearsWithData(periods(null))).map(async (year) => {
      // Left out when it fails: the browser asks for it again and says so if that fails too.
      const rows = await loadYear(supabase, user.id, year).catch(() => null);
      return rows ? [[year, rows] as const] : [];
    }),
  );

  return (
    <Dashboard
      name={user.name}
      cards={cards}
      months={months}
      initialYears={Object.fromEntries(years.flat())}
      netWorth={<NetWorthStrip loaded={netWorth} />}
      today={new Date().toISOString().slice(0, 10)}
    />
  );
}
