import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * For admin pages and actions: returns the database client for an admin,
 * and shows "not found" to everyone else. The database rules check the
 * admin role again on every change, so this is not the only protection.
 */
export async function requireAdmin(next = "/admin") {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", auth.user.id)
    .maybeSingle();
  if (profile?.role !== "admin") notFound();
  return { supabase, user: auth.user };
}
