"use server";

import { createClient } from "@/lib/supabase/server";
import { saveTransactions, type SaveResult } from "@/lib/transactions/save";
import { validateSaveRequest } from "@/lib/transactions/validate";

export type { SaveResult } from "@/lib/transactions/save";

/**
 * Save a previewed statement's transactions for the signed-in user. The
 * browser sends only the parsed rows (the CSV file never leaves it); every
 * field is re-validated here. Merchant text is encrypted before it's stored.
 * Card actions live in app/cards/actions.ts.
 */
export async function saveStatement(input: unknown): Promise<SaveResult> {
  const checked = validateSaveRequest(input);
  if (!checked.ok) return checked;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { ok: false, error: "Sign in to save your transactions." };

  try {
    return await saveTransactions(supabase, userId, checked.value);
  } catch (error) {
    // Never log transaction data; the message names only the step that failed.
    console.error("save: failed", error instanceof Error ? error.message : "unknown error");
    return { ok: false, error: "We couldn't save these transactions. Please try again." };
  }
}
