"use client";

import Link from "next/link";
import { useMemo } from "react";
import { cardLabel, type UserCard } from "@/lib/cards";
import { categoryName } from "@/lib/categorize/categories";
import { monthOf } from "@/lib/insights/dashboard";
import { buildYear } from "@/lib/insights/year";
import type { InsightTransaction } from "@/lib/transactions/insights";
import { Icon } from "@/app/components/Icon";
import SpendChart from "./SpendChart";
import StatTile from "./StatTile";
import { dayShort, money, monthName, monthShort, monthYear, wholeMoney } from "./format";
import { monthHref, yearHref } from "./links";
import { DashLink } from "./navigate";

const signed = (n: number) => `${n >= 0 ? "+" : "−"}${wholeMoney.format(Math.abs(n))}`;
const pct = (change: number, base: number) => (base > 0 ? ` (${Math.round((Math.abs(change) / base) * 100)}%)` : "");
const changeClass = (n: number) => (n > 0 ? " up" : n < 0 ? " down" : "");

/** One year, for one card or (`cardId` null) all of them: everything below the period picker. */
export default function YearView({
  cards,
  cardId,
  year,
  asOf,
  latestYear,
  thisYear,
  yearBefore,
}: {
  cards: readonly UserCard[];
  cardId: string | null;
  year: number;
  /** The last day counted: December 31, or the latest transaction in a year still in progress. */
  asOf: string;
  latestYear: string;
  /** Every card's transactions in the year and in the one before, newest first. */
  thisYear: readonly InsightTransaction[];
  yearBefore: readonly InsightTransaction[];
}) {
  const y = useMemo(
    () => buildYear([...thisYear, ...yearBefore].filter((r) => !cardId || r.cardId === cardId), year, asOf),
    [thisYear, yearBefore, cardId, year, asOf],
  );
  const selectedCard = cards.find((c) => c.id === cardId);
  const cardNames = new Map(cards.map((c) => [c.id, cardLabel(c)]));
  const isFullYear = asOf.endsWith("-12-31");
  const sameDates = isFullYear ? `${year - 1}` : `same dates ${year - 1}`;
  const change = y.spend - y.previousSpend;

  const categoryMax = Math.max(...y.categories.map((c) => c.spend), 1);
  const cardTotal = y.cards.reduce((s, c) => s + c.spend, 0);
  const showCards = !cardId && cards.length > 1 && y.cards.length > 0;
  const b = y.breakdown;

  return (
    <>
      {y.spend === 0 && y.categories.every((c) => c.spend === 0) ? (
        <section className="empty" aria-label="Spending insights">
          <p>No spending in {year}{selectedCard ? " on this card" : ""}.</p>
          <p>
            <DashLink href={yearHref(latestYear, cardId)}>Go to {latestYear}</DashLink> or <Link href="/upload">upload a statement</Link>.
          </p>
        </section>
      ) : (
        <>
          <div className="kpis">
            <StatTile
              tone="violet"
              icon="wallet"
              label={`Spent in ${year}`}
              value={money.format(y.spend)}
              change={
                y.hasPrevious && y.previousSpend > 0 && Math.round((change / y.previousSpend) * 100) !== 0
                  ? { direction: change > 0 ? "up" : "down", text: `${Math.round((Math.abs(change) / y.previousSpend) * 100)}%` }
                  : undefined
              }
            >
              {y.hasPrevious ? `${signed(change)} vs ${sameDates}` : `No data for ${year - 1}`}
            </StatTile>
            <StatTile tone="cyan" icon="calendar" label="Monthly average" value={money.format(y.monthlyAverage)}>
              {y.hasPrevious ? `${year - 1} averaged ${wholeMoney.format(y.previousMonthlyAverage)}` : "Months with transactions"}
            </StatTile>
            <StatTile
              tone="amber"
              icon="trend"
              label="Biggest month"
              value={y.biggestMonth ? monthName(y.biggestMonth.month) : "—"}
            >
              {y.biggestMonth
                ? `${wholeMoney.format(y.biggestMonth.spend)}${y.biggestMonth.topCategory ? `, ${wholeMoney.format(y.biggestMonth.topCategory.spend)} of it ${y.biggestMonth.topCategory.name}` : ""}`
                : ""}
            </StatTile>
            <StatTile tone="pink" icon="repeat" label="Subscriptions this year" value={money.format(y.subscriptionsSpend)}>
              {y.recurringCount > 0
                ? `${y.recurringCount} running · ${money.format(y.recurringMonthly)} a month now`
                : "None running now"}
            </StatTile>
          </div>

          <section className="dash-card" aria-labelledby="ymonths-h">
            <div className="dash-card-head">
              <h2 id="ymonths-h" className="with-icon">
                <Icon name="trend" /> Financial overview
              </h2>
              <span className="muted legend">
                <span><i className="legend-dot slice-0" aria-hidden="true" />{year}</span>
                {y.hasPrevious && (
                  <span><i className="dash-key" aria-hidden="true" />{year - 1}</span>
                )}
                {y.months.some((m) => m.partial) && (
                  <span><i className="legend-dot legend-dot-partial" aria-hidden="true" />{monthName(asOf)} so far</span>
                )}
              </span>
            </div>
            <SpendChart
              points={y.months.map((m) => {
                const reached = m.month <= monthOf(asOf);
                const previous = y.hasPrevious ? `${year - 1}: ${money.format(m.previous)}` : null;
                return {
                  key: m.month,
                  label: monthShort(m.month),
                  value: reached ? m.spend : null,
                  compare: y.hasPrevious ? m.previous : undefined,
                  tip: [monthYear(m.month), money.format(m.spend), ...(previous ? [previous] : [])],
                  description: `${monthYear(m.month)}: ${reached ? money.format(m.spend) : "not yet"}${previous ? `, ${previous}` : ""}${reached ? ". Open month" : ""}`,
                  href: reached ? monthHref(m.month, cardId) : undefined,
                  current: m.month === monthOf(asOf),
                  partial: m.partial,
                };
              })}
            />
          </section>

          <div className="dash-row">
            <section className="dash-card dash-wide" aria-labelledby="ycat-h">
              <h2 id="ycat-h">Categories this year</h2>
              <div className="table-scroll">
                <table className="mini-table year-cats">
                  <thead>
                    <tr>
                      <th scope="col">Category</th>
                      <th scope="col" className="share-col">Share of spend</th>
                      <th scope="col" className="num">{year}</th>
                      {y.hasPrevious && <th scope="col" className="num">{year - 1}</th>}
                      {y.hasPrevious && <th scope="col" className="num">Change</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {y.categories.map((c) => {
                      const d = c.spend - c.previous;
                      return (
                        <tr key={c.id}>
                          <th scope="row">{c.name}</th>
                          <td className="share-col">
                            <div className="hbar-track" aria-hidden="true">
                              <div className="hbar" style={{ width: `${(Math.max(c.spend, 0) / categoryMax) * 100}%` }} />
                            </div>
                          </td>
                          <td className="num strong">{wholeMoney.format(c.spend)}</td>
                          {y.hasPrevious && <td className="num muted">{wholeMoney.format(c.previous)}</td>}
                          {y.hasPrevious && (
                            <td className={`num change${changeClass(d)}`}>
                              {d === 0 ? "same" : `${signed(d)}${pct(d, c.previous)}`}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Total</th>
                      <td className="share-col" />
                      <td className="num strong">{wholeMoney.format(y.spend)}</td>
                      {y.hasPrevious && <td className="num muted">{wholeMoney.format(y.previousSpend)}</td>}
                      {y.hasPrevious && (
                        <td className={`num change strong${changeClass(change)}`}>
                          {signed(change)}
                          {pct(change, y.previousSpend)}
                        </td>
                      )}
                    </tr>
                  </tfoot>
                </table>
              </div>
              {y.hasPrevious && !isFullYear && (
                <p className="muted small-text rec-hint">
                  The {year - 1} column covers the same dates, Jan 1 to {dayShort(asOf)}.
                </p>
              )}
            </section>

            <div className="dash-stack">
              {showCards && (
                <section className="dash-card" aria-labelledby="ycard-h">
                  <h2 id="ycard-h">By card</h2>
                  <div className="card-split" aria-hidden="true">
                    {y.cards.map((c, i) => (
                      <span key={c.cardId} className={`split-${Math.min(i, 3)}`} style={{ width: `${(c.spend / cardTotal) * 100}%` }} />
                    ))}
                  </div>
                  <ul className="rec-list">
                    {y.cards.map((c, i) => (
                      <li key={c.cardId}>
                        <span>
                          <i className={`swatch split-${Math.min(i, 3)}`} aria-hidden="true" />
                          {cardNames.get(c.cardId) ?? "Deleted card"}
                        </span>
                        <span className="num strong">{wholeMoney.format(c.spend)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="dash-card" aria-labelledby="ysum-h">
                <h2 id="ysum-h">How the total adds up</h2>
                <ul className="rec-list sum-list">
                  <li>
                    <span>
                      Purchases <span className="muted small-text">{b.purchaseCount.toLocaleString("en-CA")}</span>
                    </span>
                    <span className="num strong">{money.format(b.purchases)}</span>
                  </li>
                  <li>
                    <span>
                      Fees &amp; interest{" "}
                      <span className="muted small-text">
                        {b.interest === 0 ? "no interest" : `${money.format(b.interest)} interest`}
                      </span>
                    </span>
                    <span className="num strong">{money.format(b.fees + b.interest)}</span>
                  </li>
                  <li>
                    <span>
                      Refunds <span className="muted small-text">{b.refundCount}</span>
                    </span>
                    <span className="num strong down-text">{b.refunds > 0 && "−"}{money.format(b.refunds)}</span>
                  </li>
                  <li className="sum-total">
                    <span>Spend</span>
                    <span className="num">{money.format(y.spend)}</span>
                  </li>
                </ul>
                <p className="muted small-text rec-hint">
                  Not counted: cash back {money.format(b.cashBack)}, card payments {money.format(b.payments)}.
                </p>
              </section>
            </div>
          </div>

          <section className="dash-card" aria-labelledby="ymerch-h">
            <h2 id="ymerch-h">Top merchants this year</h2>
            {y.merchants.length === 0 ? (
              <p className="muted">No purchases this year.</p>
            ) : (
              <div className="table-scroll">
                <table className="mini-table">
                  <thead>
                    <tr>
                      <th scope="col">Merchant</th>
                      <th scope="col">Category</th>
                      <th scope="col" className="num">Visits</th>
                      <th scope="col" className="num">Average</th>
                      <th scope="col" className="num">Spent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {y.merchants.map((m, i) => (
                      <tr key={`${m.name}-${i}`}>
                        <td className="strong">{m.name}</td>
                        <td className="muted">{m.categoryId ? categoryName(m.categoryId) : "Uncategorized"}</td>
                        <td className="num muted">{m.visits}</td>
                        <td className="num muted">{money.format(m.spend / m.visits)}</td>
                        <td className="num strong">{money.format(m.spend)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
