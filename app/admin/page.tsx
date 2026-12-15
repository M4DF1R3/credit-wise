import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SignOutButton } from "@/app/components/SignOutButton";

export const metadata: Metadata = { title: "Admin — Credit Wise", robots: { index: false } };

export default async function AdminPage() {
  const admin = await requireAdmin();
  const supabase = await createClient();

  // Admins may count roles (RLS policy "admins read all roles"). They never see
  // other users' transactions: financial tables stay own-rows-only for everyone.
  const { data: roles } = await supabase.from("user_roles").select("role");
  const total = roles?.length ?? 0;
  const admins = roles?.filter((r) => r.role === "admin").length ?? 0;

  return (
    <main className="page">
      <header className="nav nav-row">
        <Link href="/dashboard" className="logo">
          <span className="logo-mark" aria-hidden="true">◆</span> Credit Wise
        </Link>
        <div className="nav-actions">
          <span className="muted">{admin.email}</span>
          <SignOutButton />
        </div>
      </header>

      <section className="panel">
        <h1>Admin</h1>
        <p className="muted">
          App management. Admins can&apos;t see anyone&apos;s statements or transactions.
        </p>
      </section>

      <section className="features" aria-label="Stats">
        <article className="feature">
          <h2>Users</h2>
          <p className="stat">{total}</p>
        </article>
        <article className="feature">
          <h2>Admins</h2>
          <p className="stat">{admins}</p>
        </article>
      </section>
    </main>
  );
}
