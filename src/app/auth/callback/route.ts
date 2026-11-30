import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

// The link in the confirmation email lands here and signs the user in.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  const message = encodeURIComponent(
    "That link has expired or was already used. Please log in.",
  );
  return NextResponse.redirect(`${origin}/login?error=${message}`);
}
