"use server";

import { createClient } from "@/lib/supabase/server";
import { MAX_CARDS, toUserCard, validateNewCard, type UserCard } from "@/lib/cards";
import { saveTransactions, type SaveResult } from "@/lib/transactions/save";
import { validateSaveRequest } from "@/lib/transactions/validate";

export type { SaveResult } from "@/lib/transactions/save";

export type AddCardResult = { ok: true; card: UserCard } | { ok: false; error: string };

/**
 * Save a card (issuer, network, last 4) for the signed-in user. Input is
 * re-validated here: the client is never trusted. RLS keeps the row the
 * user's own and caps the count.
 */
export async function addCard(input: unknown): Promise<AddCardResult> {
  const checked = validateNewCard(input);
  if (!checked.ok) return checked;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return { ok: false, error: "Sign in to save your cards." };

  const { data, error } = await supabase
    .from("cards")
    .insert({ user_id: userId, ...checked.card })
    .select("id, issuer, network, last4")
    .single();

  if (error) {
    if (error.code === "23505") return { ok: false, error: "You've already added that card." };
    // 42501: the insert policy refused it, which for a signed-in user means the cap.
    if (error.code === "42501") return { ok: false, error: `You can save up to ${MAX_CARDS} cards.` };
    return { ok: false, error: "We couldn't save that card. Please try again." };
  }

  const card = toUserCard(data);
  return card ? { ok: true, card } : { ok: false, error: "We couldn't save that card. Please try again." };
}

/**
 * Save a previewed statement's transactions for the signed-in user. The
 * browser sends only the parsed rows (the CSV file never leaves it); every
 * field is re-validated here. Merchant text is encrypted before it's stored.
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
