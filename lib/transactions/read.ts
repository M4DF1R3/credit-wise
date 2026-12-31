import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptText } from "@/lib/crypto";
import { savedCategory } from "@/lib/categorize/categories";
import { getDataKey } from "./keys";
import { readNote } from "./notes";
import type { SavedTransaction } from "./types";

export type { SavedTransaction } from "./types";

/** The user's most recent transactions, descriptions decrypted, plus their total count. */
export async function loadRecentTransactions(
  supabase: SupabaseClient,
  userId: string,
  limit = 25,
): Promise<{ total: number; recent: SavedTransaction[] }> {
  const { data, count, error } = await supabase
    .from("transactions")
    .select("id, posted_on, amount, kind, category_id, description_ct, description_iv, description_tag, note_ct, note_iv, note_tag", {
      count: "exact",
    })
    .order("posted_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data || data.length === 0) return { total: count ?? 0, recent: [] };

  const dek = await getDataKey(supabase, userId, { create: false });
  const recent = data.map((row) => {
    let description = "(can't decrypt)";
    if (dek) {
      try {
        description = decryptText(dek, { ct: row.description_ct, iv: row.description_iv, tag: row.description_tag }, userId);
      } catch {
        // Leave the placeholder: a row that fails authentication is shown, not trusted.
      }
    }
    return {
      id: String(row.id),
      date: String(row.posted_on),
      amount: Number(row.amount),
      kind: String(row.kind),
      categoryId: savedCategory(row.category_id),
      description,
      note: readNote(dek, row, userId),
    };
  });
  return { total: count ?? recent.length, recent };
}
