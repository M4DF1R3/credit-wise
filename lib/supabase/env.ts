// Public Supabase settings. Both values are safe to ship to the browser:
// the publishable key only grants what Row-Level Security allows.
export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. See docs/SETUP.md.",
    );
  }
  return { url, key };
}
