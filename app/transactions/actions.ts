"use server";

import { createClient } from "@/lib/supabase/server";
import { recategorize, type RecategorizeResult } from "@/lib/transactions/recategorize";
import { validateCategoryChange } from "@/lib/transactions/validate";

export type { RecategorizeResult } from "@/lib/transactions/recategorize";

/**
 * Change a saved transaction's category. It becomes the user's own category
 * for that merchant: every saved transaction from the merchant and every
 * future upload use it. Input is re-validated here.
 */
export async function changeCategory(input: unknown): Promise<RecategorizeResult> {
  const checked = validateCategoryChange(input);
  if (!checked.ok) return checked;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { ok: false, error: "Sign in to change categories." };

  try {
    return await recategorize(supabase, userId, checked.value.transactionId, checked.value.categoryId);
  } catch {
    return { ok: false, error: "We couldn't change the category. Please try again." };
  }
}
