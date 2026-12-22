import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { toRole, type Role } from "@/lib/roles";

export type CurrentUser = {
  id: string;
  email: string | null;
  name: string | null;
  role: Role;
};

/**
 * The signed-in user with their role, or null. Verifies the JWT via getClaims().
 * Looked up once per request, however many layouts and pages ask.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  // RLS lets a user read only their own role row.
  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", claims.sub)
    .maybeSingle();

  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    name: typeof meta.full_name === "string" ? meta.full_name : null,
    role: toRole(roleRow?.role),
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  return user;
}

/** Admin-only pages 404 for everyone else, so the route's existence isn't revealed. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin") notFound();
  return user;
}
