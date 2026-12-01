import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";

// Runs before every page request. It does two jobs:
//  1. sets the Content-Security-Policy, which tells the browser which
//     scripts, images and connections this site is allowed to use;
//  2. keeps the user's login session fresh.

function contentSecurityPolicy(nonce: string) {
  const isDev = process.env.NODE_ENV === "development";
  let supabase = "";
  let supabaseLive = "";
  try {
    const url = new URL(SUPABASE_URL);
    supabase = url.origin;
    supabaseLive = `${url.protocol === "https:" ? "wss" : "ws"}://${url.host}`;
  } catch {
    // not configured yet
  }
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Pictures may only come from this site and our own Supabase storage.
    `img-src 'self' blob: data: ${supabase}`,
    "font-src 'self'",
    `connect-src 'self' ${supabase} ${supabaseLive}`,
    "worker-src 'self'", // the small offline-page worker
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = contentSecurityPolicy(nonce);

  // Next.js reads the nonce from the request headers and adds it to its own scripts.
  const next = () => {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("Content-Security-Policy", csp);
    const result = NextResponse.next({ request: { headers } });
    result.headers.set("Content-Security-Policy", csp);
    return result;
  };

  let response = next();
  if (!isSupabaseConfigured) return response;

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = next();
        list.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });
  // Verifies the login token and renews it when it is about to expire.
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
      // Background page pre-loads do not need a fresh policy or session check.
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
