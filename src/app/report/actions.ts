"use server";

import { redirect } from "next/navigation";
import { safeNext, UUID } from "@/lib/config";
import { REPORT_REASONS } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";

export async function submitReport(form: FormData) {
  const text = (key: string) => String(form.get(key) ?? "").trim();
  const id = (key: string) => (UUID.test(text(key)) ? text(key) : null);
  const storeId = id("store");
  const productId = id("product");
  const messageId = id("message");
  const next = safeNext(text("next"));

  const query = new URLSearchParams();
  if (storeId) query.set("store", storeId);
  if (productId) query.set("product", productId);
  if (messageId) query.set("message", messageId);
  query.set("next", next);
  const here = `/report?${query}`;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/login?next=${encodeURIComponent(here)}`);

  const reason = text("reason");
  if (!REPORT_REASONS.includes(reason)) {
    redirect(`${here}&error=${encodeURIComponent("Please choose a reason.")}`);
  }

  const { error } = await supabase.from("reports").insert({
    reporter_id: auth.user.id,
    store_id: storeId,
    product_id: productId,
    message_id: messageId,
    reason,
    details: text("details").slice(0, 2000),
  });
  if (error) {
    redirect(
      `${here}&error=${encodeURIComponent("We could not send your report. Please try again.")}`,
    );
  }
  redirect(`${here}&sent=1`);
}
