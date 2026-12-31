"use client";

import Link from "next/link";
import { useMemo } from "react";
import { cardLabel, type UserCard } from "@/lib/cards";
import { categoryName } from "@/lib/categorize/categories";
import { addMonths, buildDashboard, isSpend, merchantName, monthOf } from "@/lib/insights/dashboard";
import { windowStart } from "@/lib/insights/view";
import type { InsightTransaction } from "@/lib/transactions/insights";
import BankCard from "@/app/components/BankCard";
import { Icon, transactionIcon } from "@/app/components/Icon";
import TransactionTable from "@/app/components/TransactionTable";
import CardCarousel from "./CardCarousel";
import SpendChart from "./SpendChart";
import SpendingBreakdown from "./SpendingBreakdown";
import StatTile from "./StatTile";
import { dayShort, money, monthName, monthShort, monthYear, wholeMoney } from "./format";
import { monthHref as href, yearHref } from "./links";
import { DashLink } from "./navigate";

const RECENT_ROWS = 5;
const MAX_TABLE_ROWS = 100;

/** One month, for one card or (`cardId` null) all of them: everything below the period picker. */
export default function MonthView({
  holder,
  cards,
  cardId,
  month,
  thisYear,
  yearBefore,
  today,
  hrefFor,
}: {
  holder: string | null;
  cards: readonly UserCard[];
  cardId: string | null;
  month: string;
  /** Every card's transactions in the month's year and in the one before, newest first. */
  thisYear: readonly InsightTransaction[];
  yearBefore: readonly InsightTransaction[];
  today: string;
  /** The address of another card's view, or all cards' (null). */
  hrefFor: (cardId: string | null) => string;
}) {
  const showCard = !cardId && cards.length > 1;
  // Kept until the rows or the view change: the table starts over when it's given new rows.
  const { d, monthRows, tableRows } = useMemo(() => {
    const first = windowStart(month);
    const rows = [...thisYear, ...yearBefore].filter(
      (r) => (!cardId || r.cardId === cardId) && monthOf(r.date) >= first && monthOf(r.date) <= month,
    );
    const monthRows = rows.filter((r) => monthOf(r.date) === month);
    const cardNames = new Map(cards.map((c) => [c.id, cardLabel(c)]));
    const tableRows = monthRows.map((r) => ({ ...r, card: cardNames.get(r.cardId) }));
    return { d: buildDashboard(rows, month, today), monthRows, tableRows };
  }, [thisYear, yearBefore, cardId, month, cards, today]);

  const change = d.spend - d.previousSpend;
  const changePct = d.previousSpend > 0 ? Math.round((change / d.previousSpend) * 100) : null;
  const prevMonth = addMonths(month, -1);

  const selectedCard = cards.find((c) => c.id === cardId);

  const spendByCard = new Map<string, number>();
  for (const r of monthRows) {
    if (isSpend(r.kind)) spendByCard.set(r.cardId, (spendByCard.get(r.cardId) ?? 0) + r.amount);
  }
  // A filtered dashboard only has that card's rows, so it only shows that card.
  const shownCards = selectedCard ? [selectedCard] : cards;
  const last4 = new Map(cards.map((c) => [c.id, c.last4]));

  return (
    <>
      <div className="kpis">
        <StatTile
          tone="violet"
          icon="wallet"
          label="Spent this month"
          value={money.format(d.spend)}
          change={changePct ? { direction: change > 0 ? "up" : "down", text: `${Math.abs(changePct)}%` } : undefined}
        >
          {d.previousSpend > 0
            ? `${change >= 0 ? "+" : "−"}${money.format(Math.abs(change))} vs ${monthName(prevMonth)}`
            : "No data for last month"}
        </StatTile>
        <StatTile tone="cyan" icon="calendar" label="Daily average" value={money.format(d.dailyAverage)}>
          Over {d.daysCounted} {d.daysCounted === 1 ? "day" : "days"}
        </StatTile>
        <StatTile tone="amber" icon="repeat" label="Recurring per month" value={money.format(d.recurringMonthly)}>
          {d.recurring.length} {d.recurring.length === 1 ? "charge" : "charges"} found
        </StatTile>
        <StatTile tone="pink" icon="trend" label="Spent this year" value={money.format(d.ytdSpend)}>
          {month.endsWith("-01")
            ? `January ${month.slice(0, 4)}`
            : `Jan–${monthShort(month)} ${month.slice(0, 4)}`}
          {" · "}
          <DashLink href={yearHref(month.slice(0, 4), cardId)}>See the year</DashLink>
        </StatTile>
      </div>

      <div className="dash-row">
        <section className="dash-card dash-wide" aria-labelledby="monthly-h">
          <div className="dash-card-head">
            <h2 id="monthly-h" className="with-icon">
              <Icon name="trend" /> Financial overview
            </h2>
            <span className="muted legend">
              <span><i className="legend-dot slice-0" aria-hidden="true" />Monthly spend</span>
              {d.average12 > 0 && (
                <span><i className="dash-key" aria-hidden="true" />12-month average {wholeMoney.format(d.average12)}</span>
              )}
            </span>
          </div>
          <SpendChart
            average={d.average12}
            points={d.months.map((m) => ({
              key: m.month,
              label: monthShort(m.month),
              value: m.spend,
              tip: [monthYear(m.month), money.format(m.spend)],
              description: `${monthYear(m.month)}: ${money.format(m.spend)}`,
              href: href(m.month, cardId),
              current: m.month === month,
            }))}
          />
        </section>

        <section className="dash-card" aria-labelledby="cards-h">
          <div className="dash-card-head">
            <h2 id="cards-h">
              My cards <span className="count">{cards.length}</span>
            </h2>
            <Link href="/cards" className="text-link">+ Add card</Link>
          </div>
          <CardStrip
            cards={shownCards}
            holder={holder}
            spend={spendByCard}
            month={month}
            filtered={selectedCard !== undefined}
            hrefFor={hrefFor}
          />
        </section>
      </div>

      <div className="dash-row">
        <section className="dash-card dash-wide" aria-labelledby="recent-h">
          <div className="dash-card-head">
            <h2 id="recent-h">Recent transactions</h2>
            <a href="#transactions" className="text-link">
              View all <Icon name="right" size={14} />
            </a>
          </div>
          <ul className="recent">
            {monthRows.slice(0, RECENT_ROWS).map((r) => (
              <li key={r.id}>
                <span className="tile-icon tone-violet">
                  <Icon name={transactionIcon(r.kind, r.categoryId)} />
                </span>
                <span className="recent-name">
                  <span className="strong">{merchantName(r.description)}</span>
                  <span className="muted">{dayShort(r.date)}</span>
                </span>
                <span className="recent-card muted">{last4.has(r.cardId) && `•••• ${last4.get(r.cardId)}`}</span>
                <span className="recent-category">
                  <span className="pill">
                    {r.kind === "payment" ? "Payment" : r.kind === "reward" ? "Cash back" : categoryName(r.categoryId)}
                  </span>
                </span>
                <span className={`num strong${r.amount < 0 ? " credit" : ""}`}>{money.format(r.amount)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="dash-card" aria-labelledby="cat-h">
          <h2 id="cat-h">Spending breakdown</h2>
          <SpendingBreakdown categories={d.categories} total={d.spend} />
        </section>
      </div>

      <div className="dash-row">
        <section className="dash-card" aria-labelledby="merch-h">
          <h2 id="merch-h">Top merchants</h2>
          {d.merchants.length === 0 ? (
            <p className="muted">No purchases this month.</p>
          ) : (
            <table className="mini-table">
              <thead>
                <tr>
                  <th scope="col">Merchant</th>
                  <th scope="col" className="num">Visits</th>
                  <th scope="col" className="num">Spent</th>
                </tr>
              </thead>
              <tbody>
                {d.merchants.map((m, i) => (
                  <tr key={`${m.name}-${i}`}>
                    <td>
                      <span className="strong">{m.name}</span>
                      <br />
                      <span className="muted small-text">{m.categoryId ? categoryName(m.categoryId) : "Uncategorized"}</span>
                    </td>
                    <td className="num muted">{m.visits}</td>
                    <td className="num strong">{money.format(m.spend)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="dash-card" aria-labelledby="rec-h">
          <div className="dash-card-head">
            <h2 id="rec-h">Recurring charges</h2>
            {d.recurring.length > 0 && <span className="muted num">{money.format(d.recurringMonthly * 12)} / year</span>}
          </div>
          {d.recurring.length === 0 ? (
            <p className="muted">
              None yet. Set a transaction&apos;s category to Subscriptions and it shows up here.
            </p>
          ) : (
            <ul className="rec-list">
              {d.recurring.map((r, i) => (
                <li key={`${r.name}-${i}`}>
                  <span>
                    <span className="strong">{r.name}</span>{" "}
                    {r.isNew && <span className="tag tag-new">new</span>}
                    {r.priceIncrease > 0 && <span className="tag tag-up">up {money.format(r.priceIncrease)}</span>}
                  </span>
                  <span className="muted num small-text">next {dayShort(r.nextDate)}</span>
                  <span className="num strong">{money.format(r.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {d.recurring.length > 0 && (
            <p className="muted small-text rec-hint">
              Everything in the Subscriptions category. Change a transaction&apos;s category below to add or remove one.
            </p>
          )}
        </section>
      </div>

      <section aria-labelledby="tx-h" className="dash-card dash-tx" id="transactions">
        <div className="nav-row">
          <h2 id="tx-h">Transactions in {monthYear(month)}</h2>
          <Link href="/upload" className="secondary small">
            Upload a statement
          </Link>
        </div>
        <p className="muted">
          {monthRows.length} {monthRows.length === 1 ? "transaction" : "transactions"}
          {monthRows.length > MAX_TABLE_ROWS && `, showing the latest ${MAX_TABLE_ROWS}. Search covers all of them`}.
        </p>
        {tableRows.length > 0 && <TransactionTable key={`${month}-${cardId ?? "all"}`} transactions={tableRows} showCard={showCard} limit={MAX_TABLE_ROWS} searchable />}
      </section>
    </>
  );
}

/** The user's cards, one at a time, with what each one was charged this month. */
function CardStrip({
  cards,
  holder,
  spend,
  month,
  filtered,
  hrefFor,
}: {
  cards: readonly UserCard[];
  holder: string | null;
  spend: ReadonlyMap<string, number>;
  month: string;
  filtered: boolean;
  hrefFor: (cardId: string | null) => string;
}) {
  return (
    <CardCarousel
      key={cards.map((c) => c.id).join()}
      items={cards.map((c) => ({
        id: c.id,
        label: cardLabel(c),
        content: (
          <>
            <BankCard
              card={c}
              holder={holder}
              figure={{ label: `Spent in ${monthShort(month)}`, value: money.format(spend.get(c.id) ?? 0) }}
            />
            <div className="card-buttons">
              <Link href="/upload" className="cta small">
                <Icon name="upload" size={15} /> Upload
              </Link>
              {filtered ? (
                <DashLink href={hrefFor(null)} className="secondary small">All cards</DashLink>
              ) : (
                <DashLink href={hrefFor(c.id)} className="secondary small" aria-label={`Show only ${cardLabel(c)}`}>
                  Only this
                </DashLink>
              )}
              <Link href="/cards" className="secondary small">Manage</Link>
            </div>
          </>
        ),
      }))}
    />
  );
}
