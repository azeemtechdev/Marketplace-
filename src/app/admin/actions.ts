"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { safeNext, UUID } from "@/lib/config";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

function done(form: FormData, fallback: string, result: { error?: string; message?: string }): never {
  const back = safeNext(text(form, "back"), fallback);
  const [key, value] = result.error ? ["error", result.error] : ["message", result.message ?? ""];
  revalidatePath("/", "layout");
  // Admin changes (suspending a store, hiding a section) must show at once.
  revalidateTag("market", { expire: 0 });
  revalidateTag("categories", { expire: 0 });
  redirect(`${back}${back.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}`);
}

/** Verify / unverify / suspend / reopen a store. */
export async function updateStore(form: FormData) {
  const { supabase } = await requireAdmin("/admin/stores");
  const id = text(form, "store_id");
  const change = text(form, "change");
  const values =
    change === "verify" ? { is_verified: true }
    : change === "unverify" ? { is_verified: false }
    : change === "suspend" ? { status: "suspended" }
    : change === "reopen" ? { status: "active" }
    : null;
  if (!UUID.test(id) || !values) done(form, "/admin/stores", { error: "Unknown action." });

  const { data, error } = await supabase.from("stores").update(values!).eq("id", id).select("name");
  if (error || !data?.length) {
    done(form, "/admin/stores", { error: "The store could not be updated." });
  }
  const what = { verify: "verified", unverify: "no longer verified", suspend: "suspended", reopen: "reopened" }[change];
  done(form, "/admin/stores", { message: `${data![0].name} is now ${what}.` });
}

export async function updateReport(form: FormData) {
  const { supabase, user } = await requireAdmin("/admin/reports");
  const id = text(form, "report_id");
  const status = text(form, "status");
  if (!UUID.test(id) || !["open", "reviewing", "resolved", "dismissed"].includes(status)) {
    done(form, "/admin/reports", { error: "Unknown action." });
  }
  const closed = status === "resolved" || status === "dismissed";
  const { error } = await supabase
    .from("reports")
    .update({
      status,
      admin_note: text(form, "admin_note").slice(0, 2000) || null,
      resolved_by: closed ? user.id : null,
    })
    .eq("id", id);
  done(form, "/admin/reports", error ? { error: "The report could not be updated." } : { message: "Report updated." });
}

function slugify(value: string) {
  return value.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Add a market section, or edit one when the form carries an id. */
export async function saveCategory(form: FormData) {
  const { supabase } = await requireAdmin("/admin/categories");
  const id = text(form, "category_id");
  const name = text(form, "name");
  const sortOrder = Number(text(form, "sort_order") || 0);
  if (name.length < 2 || name.length > 60) {
    done(form, "/admin/categories", { error: "Section name must be 2 to 60 characters." });
  }
  if (!Number.isInteger(sortOrder)) {
    done(form, "/admin/categories", { error: "Position must be a whole number." });
  }
  const values = {
    name,
    description: text(form, "description").slice(0, 200),
    icon: text(form, "icon").slice(0, 8),
    sort_order: sortOrder,
  };

  const { error } = id
    ? await supabase
        .from("categories")
        .update({ ...values, is_active: form.get("is_active") === "on" })
        .eq("id", id)
    : await supabase.from("categories").insert({ ...values, slug: slugify(name) });
  if (error) {
    done(form, "/admin/categories", {
      error:
        error.code === "23505"
          ? "A section with that name already exists."
          : "The section could not be saved.",
    });
  }
  done(form, "/admin/categories", { message: id ? `${name} saved.` : `${name} added.` });
}

const TEST_RESULTS: Record<string, string> = {
  sent: "Test email handed to the email service. It should reach your inbox within a minute.",
  not_set_up: "Email is not set up yet. Follow the \"Email notifications\" steps in supabase/README.md.",
  no_email: "Your account has no confirmed email address.",
  limit: "Too many emails were sent to you in the last hour. Try again later.",
  error: "The database could not send the email. The reason is in the list below.",
};

export async function sendTestEmail(form: FormData) {
  const { supabase } = await requireAdmin("/admin/emails");
  const { data: status, error } = await supabase.rpc("send_test_email");
  const result = error ? "error" : String(status);
  done(form, "/admin/emails", result === "sent" ? { message: TEST_RESULTS.sent } : { error: TEST_RESULTS[result] ?? TEST_RESULTS.error });
}
