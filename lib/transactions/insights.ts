import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptText } from "@/lib/crypto";
import { savedCategory } from "@/lib/categorize/categories";
import type { InsightRow } from "@/lib/insights/dashboard";
import { monthEnds, type PeriodRow } from "@/lib/insights/periods";
import { getDataKey } from "./keys";
import { readNote } from "./notes";
import type { SavedTransaction } from "./types";

export type InsightTransaction = InsightRow & SavedTransaction & { cardId: string };

const PAGE = 1000; // PostgREST's default max rows per request
const MAX_PAGES = 100;

type Row = Record<string, unknown>;
type PageResult = { data: Row[] | null; count: number | null; error: { code: string; message: string } | null };

/** Every row of a query: the first page says how many there are, the rest load together. */
async function loadAllPages(page: (from: number, to: number) => PromiseLike<PageResult>): Promise<Row[]> {
  const get = async (n: number) => {
    const result = await page(n * PAGE, (n + 1) * PAGE - 1);
    if (result.error) {
      console.error("Loading transactions failed:", result.error.code, result.error.message);
      throw new Error("Couldn't load transactions");
    }
    return result;
  };
  const first = await get(0);
  const pages = Math.min(Math.ceil((first.count ?? 0) / PAGE), MAX_PAGES);
  const rest = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, i) => get(i + 1)));
  return [first, ...rest].flatMap((r) => r.data ?? []);
}

/**
 * When the user has transactions: the latest date in each month on each card,
 * for `groupPeriods`. Reads only dates and card ids.
 */
export async function loadMonthEnds(supabase: SupabaseClient): Promise<PeriodRow[]> {
  const rows = await loadAllPages((from, to) =>
    supabase
      .from("transactions")
      .select("posted_on, card_id", { count: from === 0 ? "exact" : undefined })
      .order("posted_on", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to),
  );
  return monthEnds(rows.map((r) => ({ date: String(r.posted_on), cardId: String(r.card_id) })));
}

/**
 * The user's transactions in one calendar year ("yyyy") on every card, newest
 * first, descriptions decrypted server-side. RLS returns only their own rows.
 * Throws when they can't all be loaded, so a part of a year is never shown as the whole.
 */
export async function loadYear(supabase: SupabaseClient, userId: string, year: string): Promise<InsightTransaction[]> {
  // Started now, used once the rows are in. The no-op catch is only for the case where
  // the rows fail first; awaiting `key` below still throws.
  const key = getDataKey(supabase, userId, { create: false });
  key.catch(() => {});

  const raw = await loadAllPages((from, to) =>
    supabase
      .from("transactions")
      .select(
        "id, card_id, posted_on, amount, kind, category_id, merchant_hash, description_ct, description_iv, description_tag, note_ct, note_iv, note_tag",
        { count: from === 0 ? "exact" : undefined },
      )
      .gte("posted_on", `${year}-01-01`)
      .lte("posted_on", `${year}-12-31`)
      .order("posted_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to),
  );
  if (raw.length === 0) return [];

  const dek = await key;
  return raw.map((row) => {
    let description = "(can't decrypt)";
    // Readable rows are grouped by merchant name, so the hash is only sent for the others.
    let merchantHash = typeof row.merchant_hash === "string" ? row.merchant_hash : null;
    if (dek) {
      try {
        description = decryptText(
          dek,
          { ct: String(row.description_ct), iv: String(row.description_iv), tag: String(row.description_tag) },
          userId,
        );
        merchantHash = null;
      } catch {
        // Leave the placeholder: a row that fails authentication is shown, not trusted.
      }
    }
    return {
      id: String(row.id),
      cardId: String(row.card_id),
      date: String(row.posted_on),
      amount: Number(row.amount),
      kind: String(row.kind),
      categoryId: savedCategory(row.category_id),
      merchantHash,
      description,
      note: readNote(dek, row, userId),
    };
  });
}
