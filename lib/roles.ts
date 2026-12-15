/**
 * App roles. The source of truth is the `public.user_roles` table
 * (supabase/migrations/0001_roles.sql). Roles can only be changed from the
 * Supabase SQL editor or with the service role key, never by the app's users.
 *
 * Admins manage the app. They can NOT read other users' financial data:
 * RLS on financial tables stays "own rows only" for everyone, admins included.
 */
export const ROLES = ["user", "admin"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Unknown or missing values fall back to the least-privileged role. */
export function toRole(value: unknown): Role {
  return isRole(value) ? value : "user";
}

/** Only allow same-site relative paths as post-login redirects (blocks open redirects). */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }
  return next;
}
