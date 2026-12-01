import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChatButton } from "@/components/ChatButton";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";
import { formatNaira, one, UUID } from "@/lib/config";
import { orderDate, PAYMENT_METHODS, type OrderStatus } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { setOrderStatus, submitReview } from "../actions";

export const metadata: Metadata = { title: "Order" };

const STEPS: OrderStatus[] = ["pending", "confirmed", "out_for_delivery", "delivered"];
const STEP_LABELS = ["Order placed", "Seller confirmed", "On the way", "Delivered"];

function StatusForm({
  orderId,
  status,
  label,
  outline,
  question,
}: {
  orderId: string;
  status: OrderStatus;
  label: string;
  outline?: boolean;
  question?: string;
}) {
  const className = outline ? "btn-outline" : "btn";
  return (
    <form action={setOrderStatus}>
      <input type="hidden" name="order_id" value={orderId} />
      <input type="hidden" name="status" value={status} />
      {question ? (
        <ConfirmButton question={question} className={className}>
          {label}
        </ConfirmButton>
      ) : (
        <button className={className}>{label}</button>
      )}
    </form>
  );
}

export default async function OrderPage({ params, searchParams }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  const { error, placed, reviewed } = (await searchParams) as Record<string, string>;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/login?next=/orders/${id}`);
  const userId = auth.user.id;

  // Security rules only return the order to its buyer, its seller and admins.
  const { data: order } = await supabase
    .from("orders")
    .select(
      "id, order_no, buyer_id, seller_id, store_id, status, payment_method, total, delivery_address, delivery_state, delivery_city, phone, note, cancelled_by, created_at, stores(name, slug), buyer:profiles!orders_buyer_id_fkey(full_name), order_items(id, product_id, product_name, unit_price, quantity), reviews(rating, comment)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!order) notFound();

  const status = order.status as OrderStatus;
  const iAmBuyer = order.buyer_id === userId;
  const iAmSeller = order.seller_id === userId;
  const isAdminOnly = !iAmBuyer && !iAmSeller; // only admins can see other people's orders
  const store = one(order.stores);
  const review = one(order.reviews);
  const step = STEPS.indexOf(status);

  // The seller can only reply in a chat the buyer has already started.
  const { data: chat } = iAmSeller
    ? await supabase
        .from("conversations")
        .select("id")
        .eq("buyer_id", order.buyer_id)
        .eq("store_id", order.store_id)
        .maybeSingle()
    : { data: null };

  const whatNext: Partial<Record<OrderStatus, string>> = isAdminOnly
    ? {}
    : iAmSeller
    ? {
        pending: "Check you have the item, then confirm the order or cancel it.",
        confirmed: "Arrange delivery with the customer, then mark the order as sent out.",
        out_for_delivery: "When the customer has the item, mark the order as delivered.",
      }
    : {
        pending: "Waiting for the seller to confirm. You can still cancel.",
        confirmed: "The seller is preparing your order. Agree delivery and payment in chat.",
        out_for_delivery: "Your order is on the way. Tap the button below once you have it.",
        delivered: review ? undefined : "Your order was delivered. Please rate the store below.",
      };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link
        href={isAdminOnly ? "/admin/orders" : iAmSeller ? "/orders?view=sales" : "/orders"}
        className="text-sm text-brand hover:underline"
      >
        ← All orders
      </Link>
      {placed && <Notice message="Order placed. The seller has been notified in their orders list." />}
      {reviewed && <Notice message="Thank you. Your review has been posted." />}
      <Notice error={error} />

      <section className="card space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold">Order #{order.order_no}</h1>
          <StatusBadge status={status} />
        </div>
        <p className="text-xs text-slate-500">
          Placed {orderDate.format(new Date(order.created_at))}
          {iAmBuyer && store && (
            <>
              {" · "}
              <Link href={`/s/${store.slug}`} className="text-brand hover:underline">
                {store.name}
              </Link>
            </>
          )}
        </p>

        {status === "cancelled" ? (
          <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
            This order was cancelled
            {order.cancelled_by === userId
              ? " by you"
              : order.cancelled_by === order.seller_id
                ? " by the seller"
                : order.cancelled_by === order.buyer_id
                  ? " by the customer"
                  : order.cancelled_by
                    ? " by an admin"
                    : ""}
            .
          </p>
        ) : (
          <ol className="grid grid-cols-4 gap-1 text-center text-[11px]">
            {STEP_LABELS.map((label, index) => (
              <li key={label} aria-current={index === step ? "step" : undefined}>
                <span
                  className={`mx-auto mb-1 block h-2 rounded-full ${
                    index <= step ? "bg-brand" : "bg-slate-200"
                  }`}
                />
                <span className={index <= step ? "font-semibold text-slate-900" : "text-slate-500"}>
                  {label}
                </span>
              </li>
            ))}
          </ol>
        )}

        {whatNext[status] && <p className="text-sm text-slate-700">{whatNext[status]}</p>}

        <div className="flex flex-wrap gap-2">
          {iAmSeller && status === "pending" && (
            <StatusForm orderId={id} status="confirmed" label="Confirm order" />
          )}
          {iAmSeller && status === "confirmed" && (
            <StatusForm orderId={id} status="out_for_delivery" label="Mark as sent out" />
          )}
          {iAmSeller && status === "out_for_delivery" && (
            <StatusForm
              orderId={id}
              status="delivered"
              label="Mark as delivered"
              question="Has the customer received this order?"
            />
          )}
          {iAmBuyer && status === "out_for_delivery" && (
            <StatusForm
              orderId={id}
              status="delivered"
              label="I have received it"
              question="Confirm that you have received this order?"
            />
          )}
          {((iAmSeller && (status === "pending" || status === "confirmed")) ||
            (iAmBuyer && status === "pending") ||
            (isAdminOnly && status !== "delivered" && status !== "cancelled")) && (
            <StatusForm
              orderId={id}
              status="cancelled"
              label="Cancel order"
              outline
              question="Cancel this order? This cannot be undone."
            />
          )}
          {iAmBuyer && <ChatButton storeId={order.store_id} back={`/orders/${id}`} />}
          {iAmSeller && chat && (
            <Link href={`/messages/${chat.id}`} className="btn-outline">
              Chat with customer
            </Link>
          )}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold">Items</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {(order.order_items ?? []).map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-2">
              <span>
                {item.quantity} ×{" "}
                {item.product_id ? (
                  <Link href={`/p/${item.product_id}`} className="text-brand hover:underline">
                    {item.product_name}
                  </Link>
                ) : (
                  item.product_name
                )}
                <span className="block text-xs text-slate-500">
                  {formatNaira(item.unit_price)} each
                </span>
              </span>
              <span className="font-medium">
                {formatNaira(Number(item.unit_price) * item.quantity)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex justify-between border-t border-slate-200 pt-3 font-bold">
          <span>Total</span>
          <span className="text-brand">{formatNaira(order.total)}</span>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Delivery fee is not included; it is agreed with the seller.
        </p>
      </section>

      <section className="card space-y-1 p-5 text-sm">
        <h2 className="font-semibold">Delivery and payment</h2>
        {!iAmBuyer && <p>Customer: {one(order.buyer)?.full_name || "Customer"}</p>}
        <p>
          {order.delivery_address}, {order.delivery_city}, {order.delivery_state}
        </p>
        <p>
          Phone:{" "}
          <a href={`tel:${order.phone}`} className="text-brand hover:underline">
            {order.phone}
          </a>
        </p>
        <p>
          Payment:{" "}
          {PAYMENT_METHODS[order.payment_method as keyof typeof PAYMENT_METHODS] ??
            order.payment_method}
        </p>
        {order.note && <p className="whitespace-pre-line text-slate-600">Note: {order.note}</p>}
      </section>

      {status === "delivered" && (review || iAmBuyer) && (
        <section className="card p-5">
          <h2 className="font-semibold">{review ? "Review" : "Rate this store"}</h2>
          {review ? (
            <div className="mt-2 text-sm">
              <p className="text-amber-500" aria-label={`${review.rating} out of 5 stars`}>
                {"★".repeat(review.rating)}
                <span className="text-slate-300">{"★".repeat(5 - review.rating)}</span>
              </p>
              {review.comment && (
                <p className="mt-1 whitespace-pre-line text-slate-700">{review.comment}</p>
              )}
            </div>
          ) : (
            <form action={submitReview} className="mt-2 space-y-3">
              <input type="hidden" name="order_id" value={id} />
              <fieldset>
                <legend className="label">Your rating</legend>
                <div className="mt-1 flex flex-wrap gap-2">
                  {[5, 4, 3, 2, 1].map((value) => (
                    <label
                      key={value}
                      className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm has-checked:border-brand has-checked:bg-teal-50"
                    >
                      <input
                        type="radio"
                        name="rating"
                        value={value}
                        required
                        className="accent-teal-700"
                      />
                      {value} <span className="text-amber-500">★</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="label">
                Tell other buyers about it (optional)
                <textarea className="input" name="comment" rows={3} maxLength={1000} />
              </label>
              <button className="btn">Post review</button>
            </form>
          )}
        </section>
      )}

      {iAmBuyer && (
        <p className="text-center text-xs text-slate-500">
          Problem with this seller?{" "}
          <Link href={`/report?store=${order.store_id}`} className="text-brand hover:underline">
            Report the store
          </Link>
        </p>
      )}
    </div>
  );
}
