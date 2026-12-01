"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { NIGERIAN_STATES, safeNext, SITE_URL } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

function withParams(path: string, params: Record<string, string>) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value),
  ).toString();
  return query ? `${path}?${query}` : path;
}

export async function signUp(form: FormData) {
  const fullName = text(form, "full_name");
  const phone = text(form, "phone");
  const email = text(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const ref = text(form, "ref"); // store link the person came through
  const next = safeNext(text(form, "next"));
  const back = (error: string) =>
    redirect(withParams("/register", { error, ref, next }));

  if (fullName.length < 2) back("Please enter your full name.");
  if (!/^\+?[0-9 ]{10,15}$/.test(phone)) back("Please enter a valid phone number.");
  if (password.length < 8) back("Password must be at least 8 characters.");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, phone, ref },
      emailRedirectTo: `${SITE_URL}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) back(error.message);

  // With "Confirm email" switched on in Supabase there is no session yet.
  if (!data.session) {
    redirect(
      withParams("/login", {
        message: "Check your email and tap the link to confirm your account.",
        next,
      }),
    );
  }
  revalidatePath("/", "layout");
  redirect(next);
}

export async function signIn(form: FormData) {
  const next = safeNext(text(form, "next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: text(form, "email").toLowerCase(),
    password: String(form.get("password") ?? ""),
  });
  if (error) {
    redirect(withParams("/login", { error: "Wrong email or password.", next }));
  }
  revalidatePath("/", "layout");
  redirect(next);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

export async function openStore(form: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/sell");

  const name = text(form, "name");
  const slug = slugify(text(form, "slug") || name);
  const state = text(form, "state");
  const back = (error: string) => redirect(withParams("/sell", { error }));

  if (name.length < 2 || name.length > 60) back("Store name must be 2 to 60 characters.");
  if (slug.length < 3) back("Store link must be at least 3 letters or numbers.");
  if (!NIGERIAN_STATES.includes(state)) back("Please choose your state.");

  const { error } = await supabase.from("stores").insert({
    owner_id: auth.user.id,
    category_id: text(form, "category_id"),
    name,
    slug,
    description: text(form, "description").slice(0, 1000),
    phone: text(form, "phone") || null,
    whatsapp: text(form, "whatsapp") || null,
    state,
    city: text(form, "city") || null,
    address: text(form, "address") || null,
  });
  if (error) {
    if (error.code === "23505") {
      back(
        error.message.includes("owner")
          ? "You already have a store."
          : "That store link is taken. Please choose another.",
      );
    }
    back("We could not open your store. Please check the form and try again.");
  }
  revalidatePath("/", "layout");
  redirect("/sell?opened=1");
}

export async function updateProfile(form: FormData) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/account");

  const fullName = text(form, "full_name");
  const phone = text(form, "phone");
  const back = (params: Record<string, string>) => redirect(withParams("/account", params));
  if (fullName.length < 2 || fullName.length > 80) back({ error: "Please enter your full name." });
  if (phone && !/^\+?[0-9 ]{10,15}$/.test(phone)) back({ error: "Please enter a valid phone number." });

  const [profile, contact] = await Promise.all([
    supabase.from("profiles").update({ full_name: fullName }).eq("id", auth.user.id),
    supabase.from("profile_private").update({ phone: phone || null }).eq("id", auth.user.id),
  ]);
  if (profile.error || contact.error) back({ error: "We could not save your details. Please try again." });
  revalidatePath("/", "layout");
  back({ message: "Your details have been saved." });
}
