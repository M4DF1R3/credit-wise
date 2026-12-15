import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

/**
 * Service-role client: bypasses Row-Level Security. Use it ONLY for tables no
 * user may touch directly (the shared merchant category cache), never for a
 * user's own financial rows. Returns null when SUPABASE_SERVICE_ROLE_KEY isn't set.
 */
export function createAdminClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  const { url } = getSupabaseEnv();
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
