import Link from "next/link";
import { Icon } from "@/app/components/Icon";
import { summarize } from "@/lib/networth/compute";
import { dayLong, money, signedMoney } from "@/lib/networth/format";
import { loadNetWorth } from "@/lib/networth/store";
import { createClient } from "@/lib/supabase/server";

/** Net worth in one line on the dashboard. Nothing until the user adds an account. */
export default async function NetWorthStrip({ userId }: { userId: string }) {
  const loaded = await loadNetWorth(await createClient(), userId);
  const summary = loaded && summarize(loaded.accounts, loaded.today);
  if (!summary) return null;
  return (
    <Link href="/net-worth" className="worth-strip">
      <span className="tile-icon tone-violet">
        <Icon name="bank" />
      </span>
      <span>Net worth</span>
      <span className="strong">{money(summary.total)}</span>
      {summary.change && (
        <span className="muted small-text">
          {signedMoney(summary.change.amount)} since {dayLong(summary.change.since)}
        </span>
      )}
      <span className="text-link">
        See accounts <Icon name="right" size={14} />
      </span>
    </Link>
  );
}
