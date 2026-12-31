import { NextResponse, type NextRequest } from "next/server";
import { isYear } from "@/lib/insights/year";
import { createClient } from "@/lib/supabase/server";
import { loadYear } from "@/lib/transactions/insights";

const headers = { "Cache-Control": "private, no-store" };

/** One year of the signed-in user's own transactions, for the dashboard to load as it's needed. */
export async function GET(request: NextRequest) {
  const year = request.nextUrl.searchParams.get("year");
  if (!isYear(year)) return NextResponse.json({ error: "Unknown year" }, { status: 400, headers });

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "Sign in first" }, { status: 401, headers });

  try {
    return NextResponse.json(await loadYear(supabase, userId, year), { headers });
  } catch {
    return NextResponse.json({ error: "Couldn't load transactions" }, { status: 500, headers });
  }
}
