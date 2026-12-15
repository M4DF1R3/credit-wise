import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { SignOutButton } from "@/app/components/SignOutButton";
import { categoryName } from "@/lib/categorize/categories";
import { createClient } from "@/lib/supabase/server";
import { loadRecentTransactions } from "@/lib/transactions/read";

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
const dateFmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

const KIND_LABEL: Record<string, string> = {
  payment: "Payment",
  reward: "Cash back / rewards",
};

export const metadata: Metadata = { title: "Dashboard — Credit Wise" };

export default async function DashboardPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { total, recent } = await loadRecentTransactions(supabase, user.id);

  return (
    <main className="page">
      <header className="nav nav-row">
        <Link href="/" className="logo">
          <span className="logo-mark" aria-hidden="true">◆</span> Credit Wise
        </Link>
        <div className="nav-actions">
          <Link href="/cards">Your cards</Link>
          {user.role === "admin" && <Link href="/admin">Admin</Link>}
          <span className="muted">{user.email}</span>
          <SignOutButton />
        </div>
      </header>

      <section className="panel">
        <h1>Welcome{user.name ? `, ${user.name.split(" ")[0]}` : ""}.</h1>
        <p className="muted">
          You&apos;re signed in{user.role === "admin" ? " as an admin" : ""}. Spending
          insights are coming next.
        </p>
      </section>

      {total === 0 ? (
        <section className="empty" aria-label="Spending insights">
          <p>No statements yet.</p>
          <p>
            <Link href="/upload">Upload a statement</Link> to get started.
          </p>
        </section>
      ) : (
        <section aria-label="Recent transactions" className="preview">
          <div className="nav-row">
            <h2>Recent transactions</h2>
            <Link href="/upload" className="secondary small">
              Upload a statement
            </Link>
          </div>
          <p className="muted">
            {total} {total === 1 ? "transaction" : "transactions"} saved. Charts are coming next.
          </p>
          <div className="table-wrap">
            <table className="tx-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Description</th>
                  <th scope="col">Category</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {recent.map((t) => (
                  <tr key={t.id}>
                    <td className="nowrap">{dateFmt.format(new Date(`${t.date}T00:00:00Z`))}</td>
                    <td>{t.description}</td>
                    <td className="nowrap">{KIND_LABEL[t.kind] ?? categoryName(t.categoryId)}</td>
                    <td className={`num nowrap${t.amount < 0 ? " credit" : ""}`}>{money.format(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
