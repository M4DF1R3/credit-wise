import type { Metadata } from "next";
import Link from "next/link";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { cardLabel, type UserCard } from "@/lib/cards";
import { loadCards } from "@/lib/cards-server";
import { categoryName } from "@/lib/categorize/categories";
import { addMonths, buildDashboard, daysInMonth, isMonth, isSpend, merchantName, monthOf, pickPeriod } from "@/lib/insights/dashboard";
import { createClient } from "@/lib/supabase/server";
import { loadInsightRowsBetween, loadPeriods, type InsightTransaction } from "@/lib/transactions/insights";
import BankCard from "@/app/components/BankCard";
import { Icon, transactionIcon } from "@/app/components/Icon";
import TransactionTable from "@/app/components/TransactionTable";
import WelcomeBanner from "@/app/components/WelcomeBanner";
import CardCarousel from "./CardCarousel";
import CardViews, { CardLink } from "./CardViews";
import DashboardFilters from "./DashboardFilters";
import NoTransactions from "./NoTransactions";
import PeriodSelect from "./PeriodSelect";
import SpendChart from "./SpendChart";
import SpendingBreakdown from "./SpendingBreakdown";
import StatTile from "./StatTile";
import ViewSwitch from "./ViewSwitch";
import YearView from "./YearView";
import { monthHref as href, yearHref } from "./links";

export const metadata: Metadata = { title: "Dashboard — Credit Wise" };

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
const wholeMoney = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const monthLong = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-CA", { month: "short", timeZone: "UTC" });
const dayShort = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });

const asDate = (month: string) => new Date(`${month}-01T00:00:00Z`);
const RECENT_ROWS = 5;
const MAX_TABLE_ROWS = 100;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; card?: string; view?: string; year?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const firstName = user.name?.split(" ")[0];
  const supabase = await createClient();
  const [cards, periods] = await Promise.all([loadCards(), loadPeriods(supabase)]);
  const selected = cards.some((c) => c.id === params.card) ? (params.card as string) : null;
  if (!periods(null).latest) return <NoTransactions firstName={firstName} />;

  if (params.view === "year") {
    return <YearView userId={user.id} cards={cards} selected={selected} periods={periods} yearParam={params.year} />;
  }

  // Every card's view is built here from one load, so switching cards needs no request.
  // Each opens on the month shown now, or its own nearest month with transactions.
  const today = new Date().toISOString().slice(0, 10);
  const requested = isMonth(params.month) ? params.month : undefined;
  const shown = pickPeriod(requested, periods(selected).months) ?? requested;
  const targets = [null, ...cards.map((c) => c.id)].map((cardId) => ({
    cardId,
    month: pickPeriod(shown, periods(cardId).months),
  }));
  const months = targets.flatMap((t) => t.month ?? []).sort();
  const last = months[months.length - 1];
  const rows = await loadInsightRowsBetween(supabase, user.id, windowStart(months[0]), `${last}-${daysInMonth(last)}`);

  const hrefFor = (cardId: string | null) => {
    const month = targets.find((t) => t.cardId === cardId)?.month ?? shown;
    return month ? href(month, cardId) : `/dashboard?${new URLSearchParams(cardId ? { card: cardId } : {})}`;
  };
  return (
    <CardViews
      selected={selected}
      views={targets.map(({ cardId, month }) => ({
        cardId,
        href: hrefFor(cardId),
        content: month ? (
          <MonthView
            user={user}
            cards={cards}
            cardId={cardId}
            month={month}
            availableMonths={periods(cardId).months}
            rows={rows.filter(
              (r) => (!cardId || r.cardId === cardId) && r.date >= windowStart(month) && monthOf(r.date) <= month,
            )}
            today={today}
            hrefFor={hrefFor}
          />
        ) : (
          <NoTransactions firstName={firstName} allCardsHref={hrefFor(null)} />
        ),
      }))}
    />
  );
}

/** The first day of the 12 months that a month's dashboard covers. */
function windowStart(month: string): string {
  return `${addMonths(month, -11)}-01`;
}

/** One month, for one card or (`cardId` null) all of them. */
function MonthView({
  user,
  cards,
  cardId,
  month,
  availableMonths,
  rows,
  today,
  hrefFor,
}: {
  user: CurrentUser;
  cards: readonly UserCard[];
  cardId: string | null;
  month: string;
  /** Months with transactions in this view, newest first: the only ones offered. */
  availableMonths: readonly string[];
  /** This view's transactions for the 12 months ending with `month`, newest first. */
  rows: readonly InsightTransaction[];
  today: string;
  /** The address of another card's view, or all cards' (null). */
  hrefFor: (cardId: string | null) => string;
}) {
  const firstName = user.name?.split(" ")[0];
  const d = buildDashboard(rows, month, today);

  const change = d.spend - d.previousSpend;
  const changePct = d.previousSpend > 0 ? Math.round((change / d.previousSpend) * 100) : null;
  const prevMonth = addMonths(month, -1);

  const monthRows = rows.filter((r) => monthOf(r.date) === month);
  const cardNames = new Map(cards.map((c) => [c.id, cardLabel(c)]));
  const showCard = !cardId && cards.length > 1;
  const tableRows = monthRows.map(({ id, date, amount, kind, categoryId, description, note, cardId: rowCard }) => ({
    id,
    date,
    amount,
    kind,
    categoryId,
    description,
    note,
    card: cardNames.get(rowCard),
  }));
  const selectedCard = cards.find((c) => c.id === cardId);

  const spendByCard = new Map<string, number>();
  for (const r of monthRows) {
    if (isSpend(r.kind)) spendByCard.set(r.cardId, (spendByCard.get(r.cardId) ?? 0) + r.amount);
  }
  // A filtered dashboard only has that card's rows, so it only shows that card.
  const shownCards = selectedCard ? [selectedCard] : cards;
  const last4 = new Map(cards.map((c) => [c.id, c.last4]));
  const monthName = monthLong.format(asDate(month));

  return (
    <main className="page dash">
      <WelcomeBanner
        tag="Your spending snapshot"
        title={`Welcome back${firstName ? `, ${firstName}` : ""}!`}
        wave
        body={`Here's where your money went in ${monthName}.`}
      />

      <div className="dash-head">
        <div>
          <p className="muted dash-scope">
            {selectedCard ? cardLabel(selectedCard) : `All cards · ${cards.length} ${cards.length === 1 ? "card" : "cards"}`}
          </p>
          <h2 className="dash-period">{monthLong.format(asDate(month))}</h2>
        </div>
        <div className="dash-controls">
          <ViewSwitch current="month" monthHref={href(month, cardId)} yearHref={yearHref(month.slice(0, 4), cardId)} />
          <PeriodSelect
            label="Month"
            name="month"
            value={month}
            options={availableMonths.map((m) => ({
              value: m,
              label: monthLong.format(asDate(m)),
            }))}
            params={cardId ? { card: cardId } : {}}
          />
          {cards.length > 1 && (
            <DashboardFilters params={{ month }} cardId={cardId} cards={cards.map((c) => ({ id: c.id, label: cardLabel(c) }))} />
          )}
        </div>
      </div>

      <div className="kpis">
        <StatTile
          tone="violet"
          icon="wallet"
          label="Spent this month"
          value={money.format(d.spend)}
          change={changePct ? { direction: change > 0 ? "up" : "down", text: `${Math.abs(changePct)}%` } : undefined}
        >
          {d.previousSpend > 0
            ? `${change >= 0 ? "+" : "−"}${money.format(Math.abs(change))} vs ${monthLong.format(asDate(prevMonth)).split(" ")[0]}`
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
            : `Jan–${monthShort.format(asDate(month))} ${month.slice(0, 4)}`}
          {" · "}
          <Link href={yearHref(month.slice(0, 4), cardId)}>See the year</Link>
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
              label: monthShort.format(asDate(m.month)),
              value: m.spend,
              tip: [monthLong.format(asDate(m.month)), money.format(m.spend)],
              description: `${monthLong.format(asDate(m.month))}: ${money.format(m.spend)}`,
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
            holder={user.name}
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
                  <span className="muted">{dayShort.format(new Date(`${r.date}T00:00:00Z`))}</span>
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
                  <span className="muted num small-text">next {dayShort.format(new Date(`${r.nextDate}T00:00:00Z`))}</span>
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
          <h2 id="tx-h">Transactions in {monthLong.format(asDate(month))}</h2>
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
    </main>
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
              figure={{ label: `Spent in ${monthShort.format(asDate(month))}`, value: money.format(spend.get(c.id) ?? 0) }}
            />
            <div className="card-buttons">
              <Link href="/upload" className="cta small">
                <Icon name="upload" size={15} /> Upload
              </Link>
              {filtered ? (
                <CardLink cardId={null} href={hrefFor(null)} className="secondary small">All cards</CardLink>
              ) : (
                <CardLink cardId={c.id} href={hrefFor(c.id)} className="secondary small" aria-label={`Show only ${cardLabel(c)}`}>
                  Only this
                </CardLink>
              )}
              <Link href="/cards" className="secondary small">Manage</Link>
            </div>
          </>
        ),
      }))}
    />
  );
}
