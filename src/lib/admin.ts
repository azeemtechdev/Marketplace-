import { notFound, redirect } from "next/navigation";
import { createClient, getUser } from "@/lib/supabase/server";

/**
 * For admin pages and actions: returns the database client for an admin,
 * and shows "not found" to everyone else. The database rules check the
 * admin role again on every change, so this is not the only protection.
 */
export async function requireAdmin(next = "/admin") {
  const supabase = await createClient();
  const auth = { user: await getUser() };
  if (!auth.user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (isAdmin !== true) notFound();
  return { supabase, user: auth.user };
}
