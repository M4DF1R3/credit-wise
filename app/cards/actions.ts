"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isCardId, toUserCard, validateNewCard, type UserCard } from "@/lib/cards";

export type CardResult = { ok: true; card: UserCard } | { ok: false; error: string };
export type DeleteResult = { ok: true } | { ok: false; error: string };

const COLUMNS = "id, issuer, network, last4";
const GENERIC_ERROR = "We couldn't save that card. Please try again.";

/** A server client plus the verified user id, or null when signed out. */
async function signedInClient() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return userId ? { supabase, userId } : null;
}

function saveError(error: { code?: string; message?: string }): string {
  if (error.code === "23505") return "You've already added that card.";
  // Logged server-side only, so a setup problem (say, a migration not run yet)
  // shows up in the logs instead of being hidden behind a vague message.
  console.error("Saving a card failed:", error.code, error.message);
  if (error.code === "42501") {
    return "We couldn't save that card because of a database permission problem. Please try again later.";
  }
  return GENERIC_ERROR;
}

function revalidate() {
  revalidatePath("/cards");
  revalidatePath("/upload");
}

/**
 * Save a card (issuer, network, last 4) for the signed-in user. Input is
 * re-validated here: the client is never trusted. RLS keeps the row the
 * user's own.
 */
export async function addCard(input: unknown): Promise<CardResult> {
  const checked = validateNewCard(input);
  if (!checked.ok) return checked;
  const session = await signedInClient();
  if (!session) return { ok: false, error: "Sign in to save your cards." };

  const { data, error } = await session.supabase
    .from("cards")
    .insert({ user_id: session.userId, ...checked.card })
    .select(COLUMNS)
    .single();
  if (error) return { ok: false, error: saveError(error) };

  const card = toUserCard(data);
  if (!card) return { ok: false, error: GENERIC_ERROR };
  revalidate();
  return { ok: true, card };
}

/** Change a card's bank, type or last 4. RLS only matches the user's own rows. */
export async function updateCard(id: unknown, input: unknown): Promise<CardResult> {
  if (!isCardId(id)) return { ok: false, error: "That card doesn't exist." };
  const checked = validateNewCard(input);
  if (!checked.ok) return checked;
  const session = await signedInClient();
  if (!session) return { ok: false, error: "Sign in to edit your cards." };

  const { data, error } = await session.supabase
    .from("cards")
    .update(checked.card)
    .eq("id", id)
    .select(COLUMNS)
    .maybeSingle();
  if (error) return { ok: false, error: saveError(error) };
  if (!data) return { ok: false, error: "That card doesn't exist." };

  const card = toUserCard(data);
  if (!card) return { ok: false, error: GENERIC_ERROR };
  revalidate();
  return { ok: true, card };
}

/** Remove one of the user's cards. */
export async function deleteCard(id: unknown): Promise<DeleteResult> {
  if (!isCardId(id)) return { ok: false, error: "That card doesn't exist." };
  const session = await signedInClient();
  if (!session) return { ok: false, error: "Sign in to edit your cards." };

  const { data, error } = await session.supabase.from("cards").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: "We couldn't delete that card. Please try again." };
  if (!data?.length) return { ok: false, error: "That card doesn't exist." };
  revalidate();
  return { ok: true };
}
