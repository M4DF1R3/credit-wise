import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { kindInfo } from "@/lib/networth/accounts";
import { accountValue, balanceEntryOn } from "@/lib/networth/compute";
import { dayLong, money, signedMoney } from "@/lib/networth/format";
import { canadaToday, loadAccountTransactions, loadNetWorth } from "@/lib/networth/store";
import { createClient } from "@/lib/supabase/server";
import LoadError from "../LoadError";
import AccountTools from "./AccountTools";
import AccountUpload from "./AccountUpload";
import DeleteEntry from "./DeleteEntry";

export const metadata: Metadata = { title: "Account — Credit Wise" };

const SHOWN = 100;

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const supabase = await createClient();
  const loaded = await loadNetWorth(supabase, user.id);
  if (!loaded) {
    return (
      <main className="page dash">
        <LoadError />
      </main>
    );
  }
  const account = loaded.accounts.find((a) => a.id === id);
  if (!account) notFound();

  const kind = kindInfo(account.kind);
  const set = balanceEntryOn(account.balances, loaded.today);
  const since = account.transactions.filter((t) => set && t.date > set.date && t.date <= loaded.today).length;
  const transactions = kind.csv ? await loadAccountTransactions(supabase, user.id, id, SHOWN) : [];

  return (
    <main className="page dash">
      <div className="worth-head">
        <div>
          <Link href="/net-worth" className="text-link">
            All accounts
          </Link>
          <h1>{account.name}</h1>
          <p className="muted">
            {kind.name}
            {set && ` · ${kind.group === "debts" ? "amount owed" : "balance"} set for ${dayLong(set.date)}`}
            {since > 0 && `, plus ${since} ${since === 1 ? "transaction" : "transactions"} since`}
          </p>
        </div>
        <p className="worth-value">{money(accountValue(account, loaded.today) ?? 0)}</p>
      </div>

      <AccountTools id={id} name={account.name} kind={account.kind} today={canadaToday()} />

      {kind.csv && (
        <section className="dash-card" aria-labelledby="account-tx-h">
          <h2 id="account-tx-h">Transactions</h2>
          <AccountUpload accountId={id} balanceDate={set?.date ?? null} />
          {transactions === null ? (
            <p className="error">We couldn&apos;t load this account&apos;s transactions. Please try again.</p>
          ) : (
            transactions.length > 0 && (
              <>
                <div className="table-scroll">
                  <table className="mini-table">
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Description</th>
                        <th scope="col" className="num">Amount</th>
                        <th scope="col" className="num">
                          <span className="visually-hidden">Delete</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((t) => (
                        <tr key={t.id}>
                          <td className="nowrap muted">{dayLong(t.date)}</td>
                          <td>{t.description}</td>
                          <td className={`num nowrap${t.amount > 0 ? " credit" : ""}`}>{signedMoney(t.amount)}</td>
                          <td className="num nowrap">
                            <DeleteEntry what="transaction" label={t.description} accountId={id} entryId={t.id} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {account.transactions.length > SHOWN && (
                  <p className="fine-print">
                    Showing the latest {SHOWN} of {account.transactions.length} transactions.
                  </p>
                )}
              </>
            )
          )}
        </section>
      )}

      <section className="dash-card" aria-labelledby="account-balances-h">
        <h2 id="account-balances-h">Balances you&apos;ve set</h2>
        <table className="mini-table">
          <thead>
            <tr>
              <th scope="col">End of</th>
              <th scope="col" className="num">{kind.group === "debts" ? "Owed" : "Balance"}</th>
              <th scope="col" className="num">
                <span className="visually-hidden">Delete</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {account.balances.map((b) => (
              <tr key={b.id}>
                <td>{dayLong(b.date)}</td>
                <td className="num strong">{money(b.balance)}</td>
                <td className="num">
                  {account.balances.length > 1 && (
                    <DeleteEntry what="balance" label={dayLong(b.date)} accountId={id} entryId={b.id} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
