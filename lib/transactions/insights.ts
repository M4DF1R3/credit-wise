import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptText } from "@/lib/crypto";
import { savedCategory } from "@/lib/categorize/categories";
import type { InsightRow } from "@/lib/insights/dashboard";
import { groupPeriods } from "@/lib/insights/periods";
import { getDataKey } from "./keys";
import { readNote } from "./notes";
import type { SavedTransaction } from "./types";

export type InsightTransaction = InsightRow & SavedTransaction & { cardId: string };

const PAGE = 1000; // PostgREST's default max rows per request
const MAX_ROWS = 20_000;

/**
 * When the user has transactions, overall and per card. Reads only dates and
 * card ids, in pages.
 */
export async function loadPeriods(supabase: SupabaseClient): Promise<ReturnType<typeof groupPeriods>> {
  const rows: { date: string; cardId: string }[] = [];
  for (let offset = 0; offset < MAX_ROWS * 5; offset += PAGE) {
    const { data, error } = await supabase
      .from("transactions")
      .select("posted_on, card_id")
      .order("posted_on", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) {
      console.error("Loading transaction months failed:", error.code, error.message);
      break;
    }
    for (const row of data ?? []) rows.push({ date: String(row.posted_on), cardId: String(row.card_id) });
    if (!data || data.length < PAGE) break;
  }
  return groupPeriods(rows);
}

/**
 * The user's transactions on every card from `from` to `to` (yyyy-mm-dd, both
 * included), newest first, descriptions decrypted server-side. RLS returns only
 * their own rows.
 */
export async function loadInsightRowsBetween(
  supabase: SupabaseClient,
  userId: string,
  from: string,
  to: string,
): Promise<InsightTransaction[]> {
  // Started now, used once the rows are in. The no-op catch is only for the case where
  // the rows fail first; awaiting `key` below still throws.
  const key = getDataKey(supabase, userId, { create: false });
  key.catch(() => {});

  const raw: Record<string, unknown>[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
    const { data, error } = await supabase
      .from("transactions")
      .select("id, card_id, posted_on, amount, kind, category_id, merchant_hash, description_ct, description_iv, description_tag, note_ct, note_iv, note_tag")
      .gte("posted_on", from)
      .lte("posted_on", to)
      .order("posted_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) {
      console.error("Loading transactions failed:", error.code, error.message);
      break;
    }
    raw.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  if (raw.length === 0) return [];

  const dek = await key;
  return raw.map((row) => {
    let description = "(can't decrypt)";
    if (dek) {
      try {
        description = decryptText(
          dek,
          { ct: String(row.description_ct), iv: String(row.description_iv), tag: String(row.description_tag) },
          userId,
        );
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
      merchantHash: typeof row.merchant_hash === "string" ? row.merchant_hash : null,
      description,
      note: readNote(dek, row, userId),
    };
  });
}
