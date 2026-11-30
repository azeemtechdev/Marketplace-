"use server";

import { redirect } from "next/navigation";
import { safeNext } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

/** "Chat with seller" button: open (or reopen) the chat with a store. */
export async function startChat(form: FormData) {
  const storeId = String(form.get("store_id") ?? "");
  const productId = String(form.get("product_id") ?? "") || null;
  const back = safeNext(String(form.get("back") ?? ""));

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/login?next=${encodeURIComponent(back)}`);

  const { data: conversationId, error } = await supabase.rpc("start_conversation", {
    p_store_id: storeId,
    p_product_id: productId,
  });
  if (error || !conversationId) redirect(back);

  redirect(`/messages/${conversationId}${productId ? `?product=${productId}` : ""}`);
}
