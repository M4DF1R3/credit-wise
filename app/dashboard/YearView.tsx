import Link from "next/link";
import { cardLabel, type UserCard } from "@/lib/cards";
import { categoryName } from "@/lib/categorize/categories";
import { monthOf } from "@/lib/insights/dashboard";
import { buildYear, isYear, yearAsOf, type YearSummary } from "@/lib/insights/year";
import { createClient } from "@/lib/supabase/server";
import { loadInsightRowsBetween } from "@/lib/transactions/insights";
import DashboardFilters from "./DashboardFilters";
import PeriodSelect from "./PeriodSelect";
import ViewSwitch from "./ViewSwitch";
import { monthHref, yearHref } from "./links";

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
const wholeMoney = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const monthLong = new Intl.DateTimeFormat("en-CA", { month: "long", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-CA", { month: "short", timeZone: "UTC" });
const dayShort = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });

const asDate = (month: string) => new Date(`${month}-01T00:00:00Z`);
const kShort = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(1)}k` : `$${Math.round(n)}`);
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${wholeMoney.format(Math.abs(n))}`;
const pct = (change: number, base: number) => (base > 0 ? ` (${Math.round((Math.abs(change) / base) * 100)}%)` : "");
const changeClass = (n: number) => (n > 0 ? " up" : n < 0 ? " down" : "");

export default async function YearView({
  userId,
  cards,
  cardId,
  latest,
  earliest,
  yearParam,
}: {
  userId: string;
  cards: readonly UserCard[];
  cardId: string | null;
  /** The user's latest transaction date (on this card, when one is picked). */
  latest: string;
  /** The user's earliest transaction date, for the year dropdown. */
  earliest: string;
  yearParam: string | undefined;
}) {
  const latestYear = Number(latest.slice(0, 4));
  const year = isYear(yearParam) && Number(yearParam) <= latestYear ? Number(yearParam) : latestYear;
  const asOf = yearAsOf(year, latest);

  const supabase = await createClient();
  const rows = await loadInsightRowsBetween(supabase, userId, `${year - 1}-01-01`, asOf, cardId);
  const y = buildYear(rows, year, asOf);

  return <YearReport y={y} latest={latest} earliest={earliest} cards={cards} cardId={cardId} />;
}

/** The yearly view itself, from numbers already worked out. */
export function YearReport({
  y,
  latest,
  earliest,
  cards,
  cardId,
}: {
  y: YearSummary;
  latest: string;
  earliest: string;
  cards: readonly UserCard[];
  cardId: string | null;
}) {
  const { year, asOf } = y;
  const latestYear = Number(latest.slice(0, 4));
  const firstYear = Math.min(Number(earliest.slice(0, 4)), year);
  const yearOptions = Array.from({ length: latestYear - firstYear + 1 }, (_, i) => String(latestYear - i)).map((v) => ({
    value: v,
    label: v,
  }));
  const selectedCard = cards.find((c) => c.id === cardId);
  const cardNames = new Map(cards.map((c) => [c.id, cardLabel(c)]));
  const isFullYear = asOf.endsWith("-12-31");
  const range = isFullYear ? "full year" : `Jan 1 to ${dayShort.format(new Date(`${asOf}T00:00:00Z`))} (year to date)`;
  const sameDates = isFullYear ? `${year - 1}` : `same dates ${year - 1}`;
  const change = y.spend - y.previousSpend;
  // The month to open when switching back to the monthly view.
  const openMonth = year === latestYear ? monthOf(latest) : `${year}-12`;

  const chartMax = Math.max(...y.months.flatMap((m) => [m.spend, m.previous]), 1);
  const categoryMax = Math.max(...y.categories.map((c) => c.spend), 1);
  const cardTotal = y.cards.reduce((s, c) => s + c.spend, 0);
  const showCards = !cardId && cards.length > 1 && y.cards.length > 0;
  const b = y.breakdown;

  return (
    <main className="page dash">
      <div className="dash-head">
        <div>
          <p className="muted dash-scope">
            {selectedCard ? cardLabel(selectedCard) : `All cards · ${cards.length} ${cards.length === 1 ? "card" : "cards"}`} · {range}
          </p>
          <h1>{year}</h1>
        </div>
        <div className="dash-controls">
          <ViewSwitch current="year" monthHref={monthHref(openMonth, cardId)} yearHref={yearHref(year, cardId)} />
          <PeriodSelect
            label="Year"
            name="year"
            value={String(year)}
            options={yearOptions}
            params={cardId ? { view: "year", card: cardId } : { view: "year" }}
          />
          {cards.length > 1 && (
            <DashboardFilters
              params={{ view: "year", year: String(year) }}
              cardId={cardId}
              cards={cards.map((c) => ({ id: c.id, label: cardLabel(c) }))}
            />
          )}
        </div>
      </div>

      {y.spend === 0 && y.categories.every((c) => c.spend === 0) ? (
        <section className="empty" aria-label="Spending insights">
          <p>No spending in {year}{selectedCard ? " on this card" : ""}.</p>
          <p>
            <Link href={yearHref(latestYear, cardId)}>Go to {latestYear}</Link> or <Link href="/upload">upload a statement</Link>.
          </p>
        </section>
      ) : (
        <>
          <div className="kpis">
            <div className="kpi">
              <p className="kpi-label">Spent in {year}</p>
              <p className="kpi-value">{money.format(y.spend)}</p>
              <p className={`kpi-note${y.hasPrevious ? changeClass(change) : ""}`}>
                {y.hasPrevious ? `${signed(change)}${pct(change, y.previousSpend)} vs ${sameDates}` : `No data for ${year - 1}`}
              </p>
            </div>
            <div className="kpi">
              <p className="kpi-label">Monthly average</p>
              <p className="kpi-value">{money.format(y.monthlyAverage)}</p>
              <p className="kpi-note">
                {y.hasPrevious ? `${year - 1} averaged ${wholeMoney.format(y.previousMonthlyAverage)}` : "Months with transactions"}
              </p>
            </div>
            <div className="kpi">
              <p className="kpi-label">Biggest month</p>
              <p className="kpi-value">{y.biggestMonth ? monthLong.format(asDate(y.biggestMonth.month)) : "—"}</p>
              <p className="kpi-note">
                {y.biggestMonth
                  ? `${wholeMoney.format(y.biggestMonth.spend)}${y.biggestMonth.topCategory ? `, ${wholeMoney.format(y.biggestMonth.topCategory.spend)} of it ${y.biggestMonth.topCategory.name}` : ""}`
                  : ""}
              </p>
            </div>
            <div className="kpi">
              <p className="kpi-label">Subscriptions this year</p>
              <p className="kpi-value">{money.format(y.subscriptionsSpend)}</p>
              <p className="kpi-note">
                {y.recurringCount > 0
                  ? `${y.recurringCount} running · ${money.format(y.recurringMonthly)} a month now`
                  : "None running now"}
              </p>
            </div>
          </div>

          <section className="dash-card" aria-labelledby="ymonths-h">
            <div className="dash-card-head">
              <h2 id="ymonths-h">
                Each month{y.hasPrevious ? `, ${year} against ${year - 1}` : ""}
              </h2>
              <span className="muted legend">
                <span><i className="swatch" aria-hidden="true" />{year}</span>
                {y.hasPrevious && (
                  <span><i className="swatch prev" aria-hidden="true" />{year - 1}</span>
                )}
                {y.months.some((m) => m.partial) && (
                  <span><i className="swatch partial" aria-hidden="true" />{monthLong.format(asDate(monthOf(asOf)))} so far</span>
                )}
              </span>
            </div>
            <div className="bars ybars">
              {y.months.map((m) => {
                const label = `${monthYear.format(asDate(m.month))}: ${money.format(m.spend)}${y.hasPrevious ? `, ${year - 1}: ${money.format(m.previous)}` : ""}`;
                const inner = (
                  <>
                    <span className="bar-value">{m.spend > 0 ? kShort(m.spend) : ""}</span>
                    <span className="bar-pair">
                      {y.hasPrevious && <span className="bar prev" style={{ height: `${(Math.max(m.previous, 0) / chartMax) * 85}%` }} />}
                      <span className={`bar${m.partial ? " partial" : ""}`} style={{ height: `${(Math.max(m.spend, 0) / chartMax) * 85}%` }} />
                    </span>
                  </>
                );
                return m.month <= monthOf(asOf) ? (
                  <Link key={m.month} href={monthHref(m.month, cardId)} className="bar-col" aria-label={`${label}. Open month`}>
                    {inner}
                  </Link>
                ) : (
                  <span key={m.month} className="bar-col" role="img" aria-label={label}>
                    {inner}
                  </span>
                );
              })}
            </div>
            <div className="bars-labels" aria-hidden="true">
              {y.months.map((m) => (
                <span key={m.month}>{monthShort.format(asDate(m.month))}</span>
              ))}
            </div>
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
                  The {year - 1} column covers the same dates, Jan 1 to {dayShort.format(new Date(`${asOf}T00:00:00Z`))}.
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
                    <span className="num strong down-text">−{money.format(b.refunds)}</span>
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
    </main>
  );
}
