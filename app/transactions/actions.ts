"use server";

import { createClient } from "@/lib/supabase/server";
import { recategorize, type RecategorizeResult } from "@/lib/transactions/recategorize";
import { saveNote, type NoteResult } from "@/lib/transactions/notes";
import { validateCategoryChange, validateNoteChange, validateTransactionId } from "@/lib/transactions/validate";

export type { RecategorizeResult } from "@/lib/transactions/recategorize";
export type { NoteResult } from "@/lib/transactions/notes";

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

/** Save, change or clear (empty text) the private note on one of the user's transactions. */
export async function changeNote(input: unknown): Promise<NoteResult> {
  const checked = validateNoteChange(input);
  if (!checked.ok) return checked;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { ok: false, error: "Sign in to add notes." };

  try {
    return await saveNote(supabase, userId, checked.value.transactionId, checked.value.note);
  } catch {
    return { ok: false, error: "We couldn't save the note. Please try again." };
  }
}

export type DeleteResult = { ok: true } | { ok: false; error: string };

/**
 * Delete one of the user's saved transactions. RLS limits the delete to their
 * own rows, so another user's id simply matches nothing.
 */
export async function deleteTransaction(input: unknown): Promise<DeleteResult> {
  const checked = validateTransactionId(input);
  if (!checked.ok) return checked;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return { ok: false, error: "Sign in to delete transactions." };

  const { data, error } = await supabase.from("transactions").delete().eq("id", checked.value).select("id");
  if (error) return { ok: false, error: "We couldn't delete the transaction. Please try again." };
  if (!data || data.length === 0) return { ok: false, error: "That transaction was already deleted." };
  return { ok: true };
}
