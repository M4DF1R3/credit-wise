import type { Metadata } from "next";
import Link from "next/link";
import StatTile from "@/app/dashboard/StatTile";
import { requireUser } from "@/lib/auth";
import { GROUP_NAMES, kindInfo, type AccountGroup } from "@/lib/networth/accounts";
import { accountValue, balanceEntryOn, summarize } from "@/lib/networth/compute";
import { dayLong, money, signedMoney } from "@/lib/networth/format";
import { canadaToday, loadNetWorth } from "@/lib/networth/store";
import { createClient } from "@/lib/supabase/server";
import AddAccount from "./AddAccount";
import LoadError from "./LoadError";
import NetWorthChart from "./NetWorthChart";

export const metadata: Metadata = { title: "Net worth — Credit Wise" };

const GROUPS: AccountGroup[] = ["cash", "investments", "assets", "debts"];

export default async function NetWorthPage() {
  const user = await requireUser();
  const loaded = await loadNetWorth(await createClient(), user.id);
  const head = (
    <div className="worth-head">
      <div>
        <h1>Net worth</h1>
        <p className="muted">Your bank accounts and investments, minus what you owe.</p>
      </div>
    </div>
  );
  if (!loaded) {
    return (
      <main className="page dash">
        {head}
        <LoadError />
      </main>
    );
  }

  const { accounts, today } = loaded;
  const summary = summarize(accounts, today);
  if (!summary) {
    return (
      <main className="page dash">
        {head}
        <p className="empty">Add your first account to start tracking. The chart starts from the day you add it.</p>
        <AddAccount today={canadaToday()} first />
      </main>
    );
  }

  const { total, groups, change, points } = summary;
  const inGroup = (group: AccountGroup) => accounts.filter((a) => kindInfo(a.kind).group === group);
  const count = (...of: AccountGroup[]) => {
    const n = of.reduce((sum, g) => sum + inGroup(g).length, 0);
    return `${n} ${n === 1 ? "account" : "accounts"}`;
  };

  return (
    <main className="page dash">
      {head}

      <div className="kpis">
        <StatTile
          tone="violet"
          icon="bank"
          label="Net worth"
          value={money(total)}
          change={
            change && change.amount !== 0
              ? { direction: change.amount > 0 ? "up" : "down", text: signedMoney(change.amount), upIsGood: true }
              : undefined
          }
        >
          {change ? `${change.amount === 0 ? "No change " : ""}since ${dayLong(change.since)}` : "Tracking starts today"}
        </StatTile>
        <StatTile tone="cyan" icon="wallet" label="Cash" value={money(groups.cash)}>
          {count("cash")}
        </StatTile>
        <StatTile tone="amber" icon="trend" label="Investments & assets" value={money(groups.investments + groups.assets)}>
          {count("investments", "assets")}
        </StatTile>
        <StatTile tone="pink" icon="down" label="Debts" value={money(groups.debts)}>
          {count("debts")}
        </StatTile>
      </div>

      <section className="dash-card" aria-labelledby="worth-chart-h">
        <h2 id="worth-chart-h">Over time</h2>
        {points.length > 1 ? (
          <NetWorthChart points={points} />
        ) : (
          <p className="muted">The chart appears tomorrow, once there&apos;s more than one day to show.</p>
        )}
      </section>

      <section className="dash-card" aria-labelledby="worth-accounts-h">
        <h2 id="worth-accounts-h">Accounts</h2>
        {GROUPS.filter((g) => inGroup(g).length > 0).map((g) => (
          <div key={g} className="worth-group">
            <h3>
              {GROUP_NAMES[g]} <span className="num">{money(groups[g])}</span>
            </h3>
            <ul className="worth-accounts">
              {inGroup(g).map((a) => (
                <li key={a.id}>
                  <Link href={`/net-worth/${a.id}`}>
                    <span>
                      <span className="strong">{a.name}</span>
                      <span className="muted small-text">
                        {kindInfo(a.kind).name} · balance set {dayLong(balanceEntryOn(a.balances, today)?.date ?? today)}
                      </span>
                    </span>
                    <span className="num strong">{money(accountValue(a, today) ?? 0)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <AddAccount today={canadaToday()} first={false} />
    </main>
  );
}
