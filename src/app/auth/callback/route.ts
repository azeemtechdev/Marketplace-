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
    if (!error) {
      const response = NextResponse.redirect(`${origin}${next}`);
      if (next === "/account/password") {
        // Arrived from a "forgot password" email: allow choosing a new
        // password without typing the old one, for the next 15 minutes.
        response.cookies.set("pw_reset", "1", {
          httpOnly: true,
          secure: origin.startsWith("https://"),
          sameSite: "lax",
          path: "/",
          maxAge: 15 * 60,
        });
      }
      return response;
    }
  }
  return NextResponse.redirect(`${origin}/login?notice=expired`);
}
