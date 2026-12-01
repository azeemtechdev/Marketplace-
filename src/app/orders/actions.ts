"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { NIGERIAN_STATES, UUID } from "@/lib/config";
import { PAYMENT_METHODS } from "@/lib/orders";
import { createClient, getUser } from "@/lib/supabase/server";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/** Messages written in the database functions are safe to show to the user. */
const friendly = (error: { code?: string; message: string }, fallback: string) =>
  error.code === "P0001" ? error.message : fallback;

export async function placeOrder(form: FormData) {
  const productId = text(form, "product_id");
  const quantity = Number(text(form, "quantity"));
  const address = text(form, "address");
  const state = text(form, "state");
  const city = text(form, "city");
  const phone = text(form, "phone");
  const payment = text(form, "payment_method");
  const note = text(form, "note").slice(0, 1000);

  const here = `/checkout?product=${productId}&qty=${quantity || 1}`;
  const back = (error: string) => redirect(`${here}&error=${encodeURIComponent(error)}`);

  const supabase = await createClient();
  const auth = { user: await getUser() };
  if (!auth.user) redirect(`/login?next=${encodeURIComponent(here)}`);

  if (!UUID.test(productId)) redirect("/search");
  if (!Number.isInteger(quantity) || quantity < 1) back("Please enter how many you want.");
  if (address.length < 5) back("Please enter your delivery address.");
  if (!NIGERIAN_STATES.includes(state)) back("Please choose your state.");
  if (city.length < 2) back("Please enter your city or area.");
  if (!/^\+?[0-9 ]{10,15}$/.test(phone)) back("Please enter a valid phone number.");
  if (!(payment in PAYMENT_METHODS)) back("Please choose how you will pay.");

  const { data: product } = await supabase
    .from("products")
    .select("store_id")
    .eq("id", productId)
    .maybeSingle();
  if (!product) back("This product is no longer available.");

  const { data: orderId, error } = await supabase.rpc("place_order", {
    p_store_id: product!.store_id,
    p_items: [{ product_id: productId, quantity }],
    p_delivery_address: address,
    p_delivery_state: state,
    p_delivery_city: city,
    p_phone: phone,
    p_payment_method: payment,
    p_note: note || null,
  });
  if (error || !orderId) {
    back(friendly(error ?? { message: "" }, "We could not place your order. Please try again."));
  }

  // Remember the delivery details for next time.
  await supabase
    .from("profile_private")
    .update({ phone, state, city, address })
    .eq("id", auth.user.id);

  revalidatePath("/", "layout");
  redirect(`/orders/${orderId}?placed=1`);
}

export async function setOrderStatus(form: FormData) {
  const orderId = text(form, "order_id");
  const status = text(form, "status");
  if (!UUID.test(orderId)) redirect("/orders");

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_order_status", {
    p_order_id: orderId,
    p_status: status,
  });
  revalidatePath("/", "layout");
  redirect(
    error
      ? `/orders/${orderId}?error=${encodeURIComponent(
          friendly(error, "We could not update the order. Please try again."),
        )}`
      : `/orders/${orderId}`,
  );
}

export async function submitReview(form: FormData) {
  const orderId = text(form, "order_id");
  const rating = Number(text(form, "rating"));
  if (!UUID.test(orderId)) redirect("/orders");
  const back = (error: string) =>
    redirect(`/orders/${orderId}?error=${encodeURIComponent(error)}`);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    back("Please choose a rating from 1 to 5 stars.");
  }

  const supabase = await createClient();
  const auth = { user: await getUser() };
  if (!auth.user) redirect(`/login?next=/orders/${orderId}`);

  const { data: order } = await supabase
    .from("orders")
    .select("store_id, stores(slug)")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) redirect("/orders");

  const { error } = await supabase.from("reviews").insert({
    order_id: orderId,
    store_id: order.store_id,
    buyer_id: auth.user.id,
    rating,
    comment: text(form, "comment").slice(0, 1000),
  });
  if (error) {
    back(
      error.code === "23505"
        ? "You have already reviewed this store. You can only review a store once."
        : "You can review an order once it has been delivered.",
    );
  }
  revalidatePath("/", "layout");
  redirect(`/orders/${orderId}?reviewed=1`);
}
