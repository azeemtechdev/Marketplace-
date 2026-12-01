"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { NIGERIAN_STATES, safeNext, SITE_URL } from "@/lib/config";
import { createClient, getUser } from "@/lib/supabase/server";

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
  if (error) {
    // Do not confirm whether an email already has an account.
    back(
      error.code === "user_already_exists" || /already/i.test(error.message)
        ? "We could not create that account. If you already have one, log in or reset your password."
        : error.code === "weak_password"
          ? "Please choose a stronger password."
          : "We could not create your account. Please check your details and try again.",
    );
  }

  // With "Confirm email" switched on in Supabase there is no session yet.
  if (!data.session) {
    redirect(
      withParams("/login", { notice: "confirm", next }),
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
    redirect(withParams("/login", { notice: "wrong", next }));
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
  const auth = { user: await getUser() };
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
  revalidateTag("market", "max");
  redirect("/sell?opened=1");
}

export async function updateProfile(form: FormData) {
  const supabase = await createClient();
  const auth = { user: await getUser() };
  if (!auth.user) redirect("/login?next=/account");

  const fullName = text(form, "full_name");
  const phone = text(form, "phone");
  const back = (params: Record<string, string>) => redirect(withParams("/account", params));
  if (fullName.length < 2 || fullName.length > 80) back({ error: "Please enter your full name." });
  if (phone && !/^\+?[0-9 ]{10,15}$/.test(phone)) back({ error: "Please enter a valid phone number." });

  const [profile, contact] = await Promise.all([
    supabase.from("profiles").update({ full_name: fullName }).eq("id", auth.user.id),
    supabase
      .from("profile_private")
      .update({ phone: phone || null, email_notifications: form.get("email_notifications") === "on" })
      .eq("id", auth.user.id),
  ]);
  if (profile.error || contact.error) back({ error: "We could not save your details. Please try again." });
  revalidatePath("/", "layout");
  back({ message: "Your details have been saved." });
}

/** Emails a link that lets the person choose a new password. */
export async function requestPasswordReset(form: FormData) {
  const email = text(form, "email").toLowerCase();
  if (/^\S+@\S+\.\S+$/.test(email)) {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${SITE_URL}/auth/callback?next=${encodeURIComponent("/account/password")}`,
    });
  }
  // Same answer whether or not the email is registered, so nobody can use
  // this form to find out who has an account.
  redirect("/forgot-password?sent=1");
}

export async function updatePassword(form: FormData) {
  const password = String(form.get("password") ?? "");
  const current = String(form.get("current_password") ?? "");
  const supabase = await createClient();
  const user = await getUser();
  if (!user) redirect("/login?next=/account/password");
  const back = (error: string) => redirect(withParams("/account/password", { error }));
  if (password.length < 8) back("Password must be at least 8 characters.");

  // Someone who just came from a "forgot password" email has proved they
  // own the email. Everyone else must type their current password, so a
  // borrowed or stolen phone cannot be used to take over the account.
  const cookieStore = await cookies();
  const fromResetEmail = cookieStore.get("pw_reset")?.value === "1";
  if (!fromResetEmail) {
    const check = user.email
      ? await supabase.auth.signInWithPassword({ email: user.email, password: current })
      : null;
    if (!check || check.error) back("Your current password is not correct.");
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    back(
      error.code === "weak_password"
        ? "Please choose a stronger password."
        : error.code === "same_password"
          ? "Choose a password you have not used before."
          : "We could not change your password. Please try again.",
    );
  }
  cookieStore.delete("pw_reset");
  redirect(withParams("/account", { message: "Your password has been changed." }));
}
