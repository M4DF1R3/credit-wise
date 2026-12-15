import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptText, encryptText } from "@/lib/crypto";
import { getDataKey } from "./keys";

export type NoteResult = { ok: true; note: string } | { ok: false; error: string };

/**
 * Save (or clear, with "") the note on one of the user's transactions,
 * encrypted with their data key. `supabase` must be the user's own client:
 * RLS limits the update to their rows.
 */
export async function saveNote(
  supabase: SupabaseClient,
  userId: string,
  transactionId: string,
  note: string,
): Promise<NoteResult> {
  const failed = { ok: false as const, error: "We couldn't save the note. Please try again." };
  let set: { note_ct: string | null; note_iv: string | null; note_tag: string | null } = {
    note_ct: null,
    note_iv: null,
    note_tag: null,
  };
  if (note) {
    const dek = await getDataKey(supabase, userId, { create: false });
    if (!dek) return failed;
    const sealed = encryptText(dek, note, userId);
    set = { note_ct: sealed.ct, note_iv: sealed.iv, note_tag: sealed.tag };
  }
  const { data, error } = await supabase.from("transactions").update(set).eq("id", transactionId).select("id");
  if (error) return failed;
  if (!data || data.length === 0) return { ok: false, error: "That transaction no longer exists." };
  return { ok: true, note };
}

/** A row's note, decrypted; "" when it has none or it fails authentication. */
export function readNote(dek: Buffer | null, row: Record<string, unknown>, userId: string): string {
  if (!dek || typeof row.note_ct !== "string" || typeof row.note_iv !== "string" || typeof row.note_tag !== "string") {
    return "";
  }
  try {
    return decryptText(dek, { ct: row.note_ct, iv: row.note_iv, tag: row.note_tag }, userId);
  } catch {
    return "";
  }
}
