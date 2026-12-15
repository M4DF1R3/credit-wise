import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getMasterKey, newDataKey, unwrapDataKey, wrapDataKey } from "@/lib/crypto";

/**
 * The signed-in user's data key, unwrapped. With `create`, a user who has none
 * yet gets a new one. Pass the user's own (RLS) Supabase client.
 */
export async function getDataKey(
  supabase: SupabaseClient,
  userId: string,
  { create }: { create: boolean },
): Promise<Buffer | null> {
  const master = getMasterKey();

  const read = async () => {
    const { data, error } = await supabase
      .from("user_keys")
      .select("dek_ct, dek_iv, dek_tag")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error("Couldn't load the encryption key");
    return data ? unwrapDataKey(master, { ct: data.dek_ct, iv: data.dek_iv, tag: data.dek_tag }, userId) : null;
  };

  const existing = await read();
  if (existing || !create) return existing;

  const dek = newDataKey();
  const wrapped = wrapDataKey(master, dek, userId);
  const { error } = await supabase
    .from("user_keys")
    .insert({ user_id: userId, dek_ct: wrapped.ct, dek_iv: wrapped.iv, dek_tag: wrapped.tag });
  if (!error) return dek;
  // 23505: another request created it first. Use that one.
  if (error.code === "23505") return read();
  throw new Error("Couldn't create the encryption key");
}
