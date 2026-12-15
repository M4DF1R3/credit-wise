import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CategoryId } from "@/lib/categorize/categories";
import { canChangeCategory } from "./types";

export type RecategorizeResult =
  | { ok: true; categoryId: CategoryId; updatedIds: string[]; merchantWide: boolean }
  | { ok: false; error: string };

/**
 * Set the category of one of the user's transactions, and remember it for
 * that merchant: the override (step 1 of the categorization pipeline) applies
 * to every saved transaction from the same merchant and to future uploads.
 * `supabase` must be the user's own client; RLS limits every read and write
 * to their rows.
 */
export async function recategorize(
  supabase: SupabaseClient,
  userId: string,
  transactionId: string,
  categoryId: CategoryId,
): Promise<RecategorizeResult> {
  const { data: tx, error } = await supabase
    .from("transactions")
    .select("id, kind, merchant_hash")
    .eq("id", transactionId)
    .maybeSingle();
  if (error) return { ok: false, error: "We couldn't change the category. Please try again." };
  if (!tx) return { ok: false, error: "That transaction no longer exists." };
  if (!canChangeCategory(String(tx.kind))) {
    return { ok: false, error: "Payments, cash back, fees and interest don't take a spending category." };
  }

  const set = { category_id: categoryId, category_source: "override" };
  const failed = { ok: false as const, error: "We couldn't change the category. Please try again." };

  // No merchant name left after normalizing (e.g. a description that was only numbers): this row only.
  if (typeof tx.merchant_hash !== "string" || !tx.merchant_hash) {
    const { error: updateError } = await supabase.from("transactions").update(set).eq("id", transactionId);
    if (updateError) return failed;
    return { ok: true, categoryId, updatedIds: [transactionId], merchantWide: false };
  }

  const { error: overrideError } = await supabase
    .from("merchant_overrides")
    .upsert(
      { user_id: userId, merchant_hash: tx.merchant_hash, category_id: categoryId, updated_at: new Date().toISOString() },
      { onConflict: "user_id,merchant_hash" },
    );
  if (overrideError) return failed;

  const { data: updated, error: updateError } = await supabase
    .from("transactions")
    .update(set)
    .eq("merchant_hash", tx.merchant_hash)
    .in("kind", ["purchase", "refund"])
    .select("id");
  if (updateError) return failed;

  return { ok: true, categoryId, updatedIds: (updated ?? []).map((r) => String(r.id)), merchantWide: true };
}
