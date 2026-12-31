import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/roles";

/** Google redirects here (via Supabase) with a one-time code to swap for a session. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    // Log only the reason, never the code or any user data.
    console.error("[auth/callback] code exchange failed:", error.code ?? error.message);
  } else {
    console.error(
      "[auth/callback] no code in callback:",
      searchParams.get("error_description") ?? searchParams.get("error") ?? "unknown",
    );
  }

  return NextResponse.redirect(`${origin}/?error=signin`);
}
