import "server-only";
import { createClient } from "@/lib/supabase/server";
import { sortCards, toUserCard, type UserCard } from "@/lib/cards";

/** The signed-in user's saved cards, sorted for display. RLS returns only their own. */
export async function loadCards(): Promise<UserCard[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("cards").select("id, issuer, network, last4");
  if (error) console.error("Loading cards failed:", error.code, error.message);
  return sortCards((data ?? []).map(toUserCard).filter((c): c is UserCard => c !== null));
}
