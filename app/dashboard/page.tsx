import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { cardLabel } from "@/lib/cards";
import { loadCards } from "@/lib/cards-server";
import { categoryName } from "@/lib/categorize/categories";
import { addMonths, buildDashboard, defaultMonth, isMonth, monthOf, monthsBetween } from "@/lib/insights/dashboard";
import { createClient } from "@/lib/supabase/server";
import { earliestTransactionDate, latestTransactionDate, loadInsightRows } from "@/lib/transactions/insights";
import TransactionTable from "@/app/components/TransactionTable";
import DashboardFilters from "./DashboardFilters";
import PeriodSelect from "./PeriodSelect";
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
const kShort = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(1)}k` : `$${Math.round(n)}`);
const SHOWN_CATEGORIES = 6;
const MAX_TABLE_ROWS = 100;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; card?: string; view?: string; year?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const supabase = await createClient();
  const cards = await loadCards();
  const cardId = cards.some((c) => c.id === params.card) ? (params.card as string) : null;

  const today = new Date().toISOString().slice(0, 10);
  const latest = await latestTransactionDate(supabase, cardId);

  if (!latest) {
    return (
      <main className="page">
        <section className="panel">
          <h1>Welcome{user.name ? `, ${user.name.split(" ")[0]}` : ""}.</h1>
          <p className="muted">Upload a statement and your spending shows up here.</p>
        </section>
        <section className="empty" aria-label="Spending insights">
          <p>{cardId ? "No transactions on this card yet." : "No statements yet."}</p>
          <p>
            <Link href="/upload">Upload a statement</Link> to get started.
          </p>
        </section>
      </main>
    );
  }

  if (params.view === "year") {
    const earliest = (await earliestTransactionDate(supabase, cardId)) ?? latest;
    return (
      <YearView userId={user.id} cards={cards} cardId={cardId} latest={latest} earliest={earliest} yearParam={params.year} />
    );
  }

  const latestMonth = monthOf(latest);
  const earliestMonth = monthOf((await earliestTransactionDate(supabase, cardId)) ?? latest);
  const month = isMonth(params.month) && params.month <= latestMonth ? params.month : defaultMonth([{ date: latest }], today);
  const rows = await loadInsightRows(supabase, user.id, month, cardId);
  const d = buildDashboard(rows, month, today);

  const change = d.spend - d.previousSpend;
  const changePct = d.previousSpend > 0 ? Math.round((change / d.previousSpend) * 100) : null;
  const prevMonth = addMonths(month, -1);

  const chartMax = Math.max(...d.months.map((m) => m.spend), d.average12, 1);
  const topCategories = d.categories.slice(0, SHOWN_CATEGORIES);
  const rest = d.categories.slice(SHOWN_CATEGORIES);
  if (rest.length > 0) {
    topCategories.push({
      id: "rest",
      name: `${rest.length} more ${rest.length === 1 ? "category" : "categories"}`,
      spend: Math.round(rest.reduce((s, c) => s + c.spend, 0) * 100) / 100,
    });
  }
  const categoryMax = Math.max(...topCategories.map((c) => c.spend), 1);

  const monthRows = rows.filter((r) => monthOf(r.date) === month);
  const cardNames = new Map(cards.map((c) => [c.id, cardLabel(c)]));
  const showCard = !cardId && cards.length > 1;
  const tableRows = monthRows.slice(0, MAX_TABLE_ROWS).map(({ id, date, amount, kind, categoryId, description, note, cardId: rowCard }) => ({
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

  return (
    <main className="page dash">
      <div className="dash-head">
        <div>
          <p className="muted dash-scope">
            {selectedCard ? cardLabel(selectedCard) : `All cards · ${cards.length} ${cards.length === 1 ? "card" : "cards"}`}
          </p>
          <h1>{monthLong.format(asDate(month))}</h1>
        </div>
        <div className="dash-controls">
          <ViewSwitch current="month" monthHref={href(month, cardId)} yearHref={yearHref(month.slice(0, 4), cardId)} />
          <PeriodSelect
            label="Month"
            name="month"
            value={month}
            options={monthsBetween(month < earliestMonth ? month : earliestMonth, latestMonth).map((m) => ({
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
        <div className="kpi">
          <p className="kpi-label">Spent this month</p>
          <p className="kpi-value">{money.format(d.spend)}</p>
          <p className={`kpi-note${change > 0 ? " up" : change < 0 ? " down" : ""}`}>
            {d.previousSpend > 0
              ? `${change >= 0 ? "+" : "−"}${money.format(Math.abs(change))}${changePct !== null ? ` (${Math.abs(changePct)}%)` : ""} vs ${monthLong.format(asDate(prevMonth)).split(" ")[0]}`
              : "No data for last month"}
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Daily average</p>
          <p className="kpi-value">{money.format(d.dailyAverage)}</p>
          <p className="kpi-note">{d.daysCounted} days</p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Recurring per month</p>
          <p className="kpi-value">{money.format(d.recurringMonthly)}</p>
          <p className="kpi-note">
            {d.recurring.length} {d.recurring.length === 1 ? "charge" : "charges"} found
          </p>
        </div>
        <div className="kpi">
          <p className="kpi-label">Spent this year</p>
          <p className="kpi-value">{money.format(d.ytdSpend)}</p>
          <p className="kpi-note">
            {month.endsWith("-01")
              ? `January ${month.slice(0, 4)}`
              : `Jan–${monthShort.format(asDate(month))} ${month.slice(0, 4)}`}
            {" · "}
            <Link href={yearHref(month.slice(0, 4), cardId)}>See the year</Link>
          </p>
        </div>
      </div>

      <div className="dash-row">
        <section className="dash-card dash-wide" aria-labelledby="monthly-h">
          <div className="dash-card-head">
            <h2 id="monthly-h">Monthly spend</h2>
            <span className="muted">12-month average {wholeMoney.format(d.average12)}</span>
          </div>
          <div className="bars">
            {d.average12 > 0 && (
              <div className="bars-avg" style={{ bottom: `${(d.average12 / chartMax) * 85}%` }} aria-hidden="true" />
            )}
            {d.months.map((m) => (
              <Link
                key={m.month}
                href={href(m.month, cardId)}
                className={`bar-col${m.month === month ? " current" : ""}`}
                aria-label={`${monthLong.format(asDate(m.month))}: ${money.format(m.spend)}`}
                aria-current={m.month === month ? "true" : undefined}
              >
                <span className="bar-value">{m.spend > 0 ? kShort(m.spend) : ""}</span>
                <span className="bar" style={{ height: `${(Math.max(m.spend, 0) / chartMax) * 85}%` }} />
              </Link>
            ))}
          </div>
          <div className="bars-labels" aria-hidden="true">
            {d.months.map((m) => (
              <span key={m.month}>{monthShort.format(asDate(m.month))}</span>
            ))}
          </div>
        </section>

        <section className="dash-card" aria-labelledby="cat-h">
          <h2 id="cat-h">Spend by category</h2>
          {topCategories.length === 0 ? (
            <p className="muted">Nothing spent this month.</p>
          ) : (
            <ul className="hbars">
              {topCategories.map((c) => (
                <li key={c.id}>
                  <div className="hbar-label">
                    <span>{c.name}</span>
                    <span className="num">{money.format(c.spend)}</span>
                  </div>
                  <div className="hbar-track" aria-hidden="true">
                    <div className="hbar" style={{ width: `${(c.spend / categoryMax) * 100}%` }} />
                  </div>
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
        </section>
      </div>

      <section aria-labelledby="tx-h" className="dash-tx">
        <div className="nav-row">
          <h2 id="tx-h">Transactions in {monthLong.format(asDate(month))}</h2>
          <Link href="/upload" className="secondary small">
            Upload a statement
          </Link>
        </div>
        <p className="muted">
          {monthRows.length} {monthRows.length === 1 ? "transaction" : "transactions"}
          {monthRows.length > tableRows.length && `, showing the latest ${tableRows.length}`}.
        </p>
        {tableRows.length > 0 && <TransactionTable key={`${month}-${cardId ?? "all"}`} transactions={tableRows} showCard={showCard} />}
      </section>
    </main>
  );
}
