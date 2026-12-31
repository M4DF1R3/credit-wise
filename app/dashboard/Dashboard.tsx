"use client";

import { useMemo, type ReactNode } from "react";
import { cardLabel, type UserCard } from "@/lib/cards";
import { monthOf } from "@/lib/insights/dashboard";
import { groupPeriods, type PeriodRow } from "@/lib/insights/periods";
import { resolveView, yearsNeeded, yearsToPreload, yearsWithData, type ViewParams } from "@/lib/insights/view";
import { TransactionEditsContext } from "@/app/components/transactionEdits";
import WelcomeBanner from "@/app/components/WelcomeBanner";
import DashSelect from "./DashSelect";
import MonthView from "./MonthView";
import NoTransactions from "./NoTransactions";
import ViewSwitch from "./ViewSwitch";
import YearView from "./YearView";
import { dayShort, monthYear } from "./format";
import { monthHref, yearHref } from "./links";
import { useDashboardParams } from "./navigate";
import { useLoadYears, useTransactions, type Years } from "./useTransactions";

const NO_ROWS: Years[string] = [];

/**
 * The dashboard. It works out what to show from the address and the years of
 * transactions it holds, so switching month, year, view or card makes no request
 * unless it lands on a year that isn't loaded yet.
 */
export default function Dashboard({
  name,
  cards,
  months,
  initialYears,
  netWorth,
  today,
}: {
  name: string | null;
  cards: readonly UserCard[];
  /** The latest transaction date in each month on each card, for every year. */
  months: readonly PeriodRow[];
  /** The years the opened view needs. One that couldn't be loaded is missing. */
  initialYears: Years;
  /** The net worth line, rendered on the server: it doesn't depend on the period or card. */
  netWorth: ReactNode;
  today: string;
}) {
  const params = useDashboardParams();
  const transactions = useTransactions(initialYears);
  const { years, failed, edits } = transactions;
  // Loaded years speak for themselves: deleting a month's last transaction takes it off the list.
  const periods = useMemo(
    () => groupPeriods([...months.filter((m) => !years[m.date.slice(0, 4)]), ...Object.values(years).flat()]),
    [months, years],
  );
  const cardIds = useMemo(() => cards.map((c) => c.id), [cards]);

  const available = yearsWithData(periods(null));
  const viewFor = (p: ViewParams) => resolveView(p, cardIds, periods);
  const view = viewFor({ view: params.get("view"), month: params.get("month"), year: params.get("year"), card: params.get("card") });
  const needed = yearsNeeded(view, available);
  useLoadYears(transactions, needed, yearsToPreload(view, available));

  const { cardId } = view;
  const firstName = name?.split(" ")[0];
  const period = view.mode === "year" ? view.year : view.month;
  /** The same period on another card, or that card's nearest one with transactions. */
  const hrefFor = (id: string | null) => {
    if (view.mode === "year") {
      const other = viewFor({ view: "year", year: view.year ?? params.get("year"), card: id });
      return yearHref((other.mode === "year" && other.year) || available[0] || today.slice(0, 4), id);
    }
    const other = viewFor({ month: view.month ?? params.get("month"), card: id });
    return monthHref((other.mode === "month" && other.month) || view.month || monthOf(today), id);
  };

  if (!period) return <NoTransactions firstName={firstName} allCardsHref={cardId ? hrefFor(null) : undefined} />;

  const { latest, months: cardMonths } = periods(cardId);
  const selectedCard = cards.find((c) => c.id === cardId);
  const scope = selectedCard ? cardLabel(selectedCard) : `All cards · ${cards.length} ${cards.length === 1 ? "card" : "cards"}`;
  const year = period.slice(0, 4);
  const yearly = view.mode === "year";
  const before = String(Number(year) - 1);
  const missing = needed.filter((y) => !years[y]);
  const rows = {
    thisYear: years[year] ?? NO_ROWS,
    // Only when the view uses it, so a year arriving in the background doesn't redo the page.
    yearBefore: (needed.includes(before) && years[before]) || NO_ROWS,
  };
  const base: Record<string, string> = yearly ? { view: "year" } : {};

  return (
    <main className="page dash">
      {yearly ? (
        <WelcomeBanner
          tag="Your year in spending"
          title={`${year} at a glance`}
          body={
            cardMonths.some((m) => m.startsWith(before))
              ? `Every month, category and card, next to ${before}.`
              : "Every month, category and card in one place."
          }
        />
      ) : (
        <WelcomeBanner
          tag="Your spending snapshot"
          title={`Welcome back${firstName ? `, ${firstName}` : ""}!`}
          wave
          body={`Here's where your money went in ${monthYear(period)}.`}
        />
      )}
      {netWorth}

      <div className="dash-head">
        <div>
          <p className="muted dash-scope">
            {scope}
            {yearly && ` · ${view.asOf.endsWith("-12-31") ? "full year" : `Jan 1 to ${dayShort(view.asOf)} (year to date)`}`}
          </p>
          <h2 className="dash-period">{yearly ? year : monthYear(period)}</h2>
        </div>
        <div className="dash-controls">
          <ViewSwitch
            current={view.mode}
            monthHref={monthHref(yearly ? monthOf(view.asOf) : period, cardId)}
            yearHref={yearHref(year, cardId)}
          />
          <DashSelect
            label={yearly ? "Year" : "Month"}
            name={yearly ? "year" : "month"}
            value={period}
            options={
              yearly
                ? yearsWithData(periods(cardId)).map((y) => ({ value: y, label: y, href: yearHref(y, cardId) }))
                : cardMonths.map((m) => ({ value: m, label: monthYear(m), href: monthHref(m, cardId) }))
            }
            params={cardId ? { ...base, card: cardId } : base}
          />
          {cards.length > 1 && (
            <DashSelect
              label="Card"
              name="card"
              value={cardId ?? ""}
              options={[
                { value: "", label: "All cards", href: hrefFor(null) },
                ...cards.map((c) => ({ value: c.id, label: cardLabel(c), href: hrefFor(c.id) })),
              ]}
              params={{ ...base, [view.mode]: period }}
            />
          )}
        </div>
      </div>

      {missing.length > 0 ? (
        <LoadingYears years={missing} failed={missing.some((y) => failed.includes(y))} />
      ) : (
        <TransactionEditsContext value={edits}>
          {yearly ? (
            <YearView
              cards={cards}
              cardId={cardId}
              year={Number(year)}
              asOf={view.asOf}
              latestYear={(latest ?? year).slice(0, 4)}
              {...rows}
            />
          ) : (
            <MonthView holder={name} cards={cards} cardId={cardId} month={period} today={today} hrefFor={hrefFor} {...rows} />
          )}
        </TransactionEditsContext>
      )}
    </main>
  );
}

/** Stands in for the numbers while a year that isn't in the browser yet is fetched. */
function LoadingYears({ years, failed }: { years: readonly string[]; failed: boolean }) {
  if (failed) {
    return (
      <div className="notice notice-error" role="alert">
        <p>We couldn&apos;t load these transactions. Check your connection and try again.</p>
        <button type="button" className="secondary small" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <div className="dash-loading" role="status">
      <p className="visually-hidden">Loading {[...years].reverse().join(" and ")}…</p>
      <div className="kpis" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="kpi placeholder" />
        ))}
      </div>
      <div className="dash-card placeholder placeholder-tall" aria-hidden="true" />
    </div>
  );
}
