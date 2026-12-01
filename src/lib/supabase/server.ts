import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";

/**
 * Supabase client for server components, server actions and route handlers.
 * One client is shared by everything that renders for the same request.
 */
export const createClient = cache(async () => {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a server component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
});

export type SessionUser = { id: string; email: string | null };

/**
 * The signed-in user, or null.
 *
 * The login token's signature is verified (locally when the project uses
 * Supabase's newer signing keys, otherwise by asking Supabase), so the id
 * can be trusted. The layout, the page and its title all share one check
 * per request instead of each making their own.
 */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (error || !id) return null;
  return { id, email: typeof data.claims.email === "string" ? data.claims.email : null };
});
