import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Icon } from "@/app/components/Icon";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin — Credit Wise", robots: { index: false } };

export default async function AdminPage() {
  await requireAdmin();
  const supabase = await createClient();

  // Admins may count roles (RLS policy "admins read all roles"). They never see
  // other users' transactions: financial tables stay own-rows-only for everyone.
  const { data: roles } = await supabase.from("user_roles").select("role");
  const total = roles?.length ?? 0;
  const admins = roles?.filter((r) => r.role === "admin").length ?? 0;

  return (
    <main className="page">
      <section className="upload-head">
        <h1>Admin</h1>
        <p className="lede">
          App management. Admins can&apos;t see anyone&apos;s statements or transactions.
        </p>
      </section>

      <section className="kpis" aria-label="Stats">
        <article className="kpi tint-violet">
          <h2 className="kpi-label">
            <span className="tile-icon tone-violet">
              <Icon name="users" />
            </span>
            Users
          </h2>
          <p className="kpi-value">{total}</p>
        </article>
        <article className="kpi tint-cyan">
          <h2 className="kpi-label">
            <span className="tile-icon tone-cyan">
              <Icon name="shield" />
            </span>
            Admins
          </h2>
          <p className="kpi-value">{admins}</p>
        </article>
      </section>
    </main>
  );
}
