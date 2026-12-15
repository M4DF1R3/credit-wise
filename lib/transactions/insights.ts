import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptText } from "@/lib/crypto";
import { addMonths, daysInMonth, type InsightRow } from "@/lib/insights/dashboard";
import { getDataKey } from "./keys";
import { readNote } from "./notes";
import type { SavedTransaction } from "./types";

export type InsightTransaction = InsightRow & SavedTransaction & { cardId: string };

const PAGE = 1000; // PostgREST's default max rows per request
const MAX_ROWS = 20_000;

/**
 * Every month ("yyyy-mm") in which the user (or one card) has a transaction,
 * newest first. Reads only the dates, in pages.
 */
export async function transactionMonths(supabase: SupabaseClient, cardId: string | null): Promise<string[]> {
  const months = new Set<string>();
  for (let offset = 0; offset < MAX_ROWS * 5; offset += PAGE) {
    let q = supabase
      .from("transactions")
      .select("posted_on")
      .order("posted_on", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (cardId) q = q.eq("card_id", cardId);
    const { data, error } = await q;
    if (error) {
      console.error("Loading transaction months failed:", error.code, error.message);
      break;
    }
    for (const row of data ?? []) months.add(String(row.posted_on).slice(0, 7));
    if (!data || data.length < PAGE) break;
  }
  return [...months].sort().reverse();
}

/** The date of the user's latest transaction (optionally on one card), or null when they have none. */
export async function latestTransactionDate(supabase: SupabaseClient, cardId: string | null): Promise<string | null> {
  let q = supabase.from("transactions").select("posted_on").order("posted_on", { ascending: false }).limit(1);
  if (cardId) q = q.eq("card_id", cardId);
  const { data, error } = await q;
  if (error) console.error("Loading latest transaction failed:", error.code, error.message);
  return data && data.length > 0 ? String(data[0].posted_on) : null;
}

/**
 * The user's transactions for the 12 months ending with `month`, descriptions
 * decrypted server-side. RLS returns only their own rows.
 */
export async function loadInsightRows(
  supabase: SupabaseClient,
  userId: string,
  month: string,
  cardId: string | null,
): Promise<InsightTransaction[]> {
  const from = `${addMonths(month, -11)}-01`;
  const to = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  return loadInsightRowsBetween(supabase, userId, from, to, cardId);
}

/** The user's transactions from `from` to `to` (yyyy-mm-dd, both included), decrypted server-side. */
export async function loadInsightRowsBetween(
  supabase: SupabaseClient,
  userId: string,
  from: string,
  to: string,
  cardId: string | null,
): Promise<InsightTransaction[]> {

  const raw: Record<string, unknown>[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
    let q = supabase
      .from("transactions")
      .select("id, card_id, posted_on, amount, kind, category_id, merchant_hash, description_ct, description_iv, description_tag, note_ct, note_iv, note_tag")
      .gte("posted_on", from)
      .lte("posted_on", to)
      .order("posted_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (cardId) q = q.eq("card_id", cardId);
    const { data, error } = await q;
    if (error) {
      console.error("Loading transactions failed:", error.code, error.message);
      break;
    }
    raw.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  if (raw.length === 0) return [];

  const dek = await getDataKey(supabase, userId, { create: false });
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
      categoryId: typeof row.category_id === "string" ? row.category_id : null,
      merchantHash: typeof row.merchant_hash === "string" ? row.merchant_hash : null,
      description,
      note: readNote(dek, row, userId),
    };
  });
}
