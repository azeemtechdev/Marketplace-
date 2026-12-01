import type { Metadata } from "next";
import Link from "next/link";
import {
  Banknote, ChevronLeft, ClipboardCheck, MapPin, MessageCircle, PackageCheck, Phone, Star,
  StickyNote, ThumbsUp, Truck, User,
} from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { ChatButton } from "@/components/ChatButton";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { StatusBadge } from "@/components/StatusBadge";
import { Stars } from "@/components/ui/bits";
import { formatNaira, one, UUID } from "@/lib/config";
import { orderDate, PAYMENT_METHODS, type OrderStatus } from "@/lib/orders";
import { createClient, getUser } from "@/lib/supabase/server";
import { setOrderStatus, submitReview } from "../actions";

export const metadata: Metadata = { title: "Order" };

const STEPS: OrderStatus[] = ["pending", "confirmed", "out_for_delivery", "delivered"];
const STEP_LABELS = ["Placed", "Confirmed", "On the way", "Delivered"];
const STEP_ICONS = [ClipboardCheck, ThumbsUp, Truck, PackageCheck];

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
  const auth = { user: await getUser() };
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

  const [{ count: earlierReviews }, { data: chat }] = await Promise.all([
    // A buyer can review each store once, however many orders they place.
    iAmBuyer && status === "delivered" && !review && order.store_id
      ? supabase
          .from("reviews")
          .select("id", { count: "exact", head: true })
          .eq("store_id", order.store_id)
          .eq("buyer_id", userId)
      : { count: 0 },
    // The seller can only reply in a chat the buyer has already started.
    iAmSeller && order.buyer_id && order.store_id
      ? supabase
          .from("conversations")
          .select("id")
          .eq("buyer_id", order.buyer_id)
          .eq("store_id", order.store_id)
          .maybeSingle()
      : { data: null },
  ]);
  const alreadyReviewedStore = (earlierReviews ?? 0) > 0;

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
        delivered:
          review || alreadyReviewedStore
            ? undefined
            : "Your order was delivered. Please rate the store below.",
      };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href={isAdminOnly ? "/admin/orders" : iAmSeller ? "/orders?view=sales" : "/orders"}
        className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-900"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        All orders
      </Link>
      {placed && <Notice message="Order placed. The seller has been notified in their orders list." />}
      {reviewed && <Notice message="Thank you. Your review has been posted." />}
      <Notice error={error} />

      <section className="card space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-extrabold">Order #{order.order_no}</h1>
          <StatusBadge status={status} />
        </div>
        <p className="text-xs text-slate-500">
          Placed {orderDate.format(new Date(order.created_at))}
          {iAmBuyer && store && (
            <>
              {" · "}
              <Link href={`/s/${store.slug}`} className="link">
                {store.name}
              </Link>
            </>
          )}
        </p>

        {status === "cancelled" ? (
          <p className="rounded-xl bg-slate-100 px-3.5 py-3 text-sm font-medium text-slate-700">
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
          <ol className="grid grid-cols-4 pt-1">
            {STEP_LABELS.map((label, index) => {
              const reached = index <= step;
              const Icon = STEP_ICONS[index];
              return (
                <li
                  key={label}
                  aria-current={index === step ? "step" : undefined}
                  className="relative flex flex-col items-center gap-1.5 text-center"
                >
                  {index > 0 && (
                    <span
                      aria-hidden
                      className={`absolute right-1/2 top-[18px] h-0.5 w-full -translate-y-1/2 ${
                        reached ? "bg-brand-600" : "bg-slate-200"
                      }`}
                    />
                  )}
                  <span
                    className={`relative flex h-9 w-9 items-center justify-center rounded-full ring-4 ring-white ${
                      reached ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" aria-hidden />
                  </span>
                  <span
                    className={`px-0.5 text-[11px] leading-tight sm:text-xs ${
                      reached ? "font-bold text-slate-900" : "font-medium text-slate-400"
                    }`}
                  >
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {whatNext[status] && (
          <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-sm font-medium text-slate-700">
            {whatNext[status]}
          </p>
        )}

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
          {iAmBuyer && order.store_id && (
            <ChatButton storeId={order.store_id} back={`/orders/${id}`} outline />
          )}
          {iAmSeller && chat && (
            <Link href={`/messages/${chat.id}`} className="btn-outline">
              <MessageCircle className="h-[18px] w-[18px]" aria-hidden />
              Chat with customer
            </Link>
          )}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="font-bold">Items</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {(order.order_items ?? []).map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-2">
              <span>
                {item.quantity} ×{" "}
                {item.product_id ? (
                  <Link href={`/p/${item.product_id}`} className="link">
                    {item.product_name}
                  </Link>
                ) : (
                  item.product_name
                )}
                <span className="block text-xs text-slate-500">
                  {formatNaira(item.unit_price)} each
                </span>
              </span>
              <span className="font-bold">
                {formatNaira(Number(item.unit_price) * item.quantity)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex items-baseline justify-between border-t border-slate-100 pt-3">
          <span className="font-bold">Total</span>
          <span className="text-2xl font-extrabold tracking-tight">{formatNaira(order.total)}</span>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Delivery fee is not included; it is agreed with the seller.
        </p>
      </section>

      <section className="card p-5">
        <h2 className="font-bold">Delivery and payment</h2>
        <dl className="mt-3 space-y-3 text-sm">
          {!iAmBuyer && (
            <div className="flex gap-3">
              <User className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
              <div>
                <dt className="sr-only">Customer</dt>
                <dd className="font-semibold">{one(order.buyer)?.full_name || "Customer"}</dd>
              </div>
            </div>
          )}
          <div className="flex gap-3">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <div>
              <dt className="sr-only">Address</dt>
              <dd>
                {order.delivery_address}, {order.delivery_city}, {order.delivery_state}
              </dd>
            </div>
          </div>
          <div className="flex gap-3">
            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <div>
              <dt className="sr-only">Phone</dt>
              <dd>
                <a href={`tel:${order.phone}`} className="link">
                  {order.phone}
                </a>
              </dd>
            </div>
          </div>
          <div className="flex gap-3">
            <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <div>
              <dt className="sr-only">Payment</dt>
              <dd>
                {PAYMENT_METHODS[order.payment_method as keyof typeof PAYMENT_METHODS] ??
                  order.payment_method}
              </dd>
            </div>
          </div>
          {order.note && (
            <div className="flex gap-3">
              <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
              <div>
                <dt className="sr-only">Note</dt>
                <dd className="whitespace-pre-line text-slate-600">{order.note}</dd>
              </div>
            </div>
          )}
        </dl>
      </section>

      {status === "delivered" && (review || (iAmBuyer && !alreadyReviewedStore && order.store_id)) && (
        <section className="card p-5">
          <h2 className="font-bold">{review ? "Review" : "Rate this store"}</h2>
          {review ? (
            <div className="mt-2 text-sm">
              <Stars value={review.rating} size="h-5 w-5" />
              {review.comment && (
                <p className="mt-1 whitespace-pre-line text-slate-700">{review.comment}</p>
              )}
            </div>
          ) : (
            <form action={submitReview} className="mt-2 space-y-3">
              <input type="hidden" name="order_id" value={id} />
              <fieldset>
                <legend className="label">Your rating</legend>
                <div className="mt-2 grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <label
                      key={value}
                      className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-slate-200 py-2.5 text-sm font-bold transition has-checked:border-gold-500 has-checked:bg-gold-100"
                    >
                      <input type="radio" name="rating" value={value} required className="sr-only" />
                      <Star className="h-5 w-5 fill-gold-400 text-gold-400" aria-hidden />
                      {value}
                    </label>
                  ))}
                </div>
                <p className="hint">1 is poor, 5 is excellent.</p>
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

      {iAmBuyer && order.store_id && (
        <p className="text-center text-xs text-slate-400">
          Problem with this seller?{" "}
          <Link href={`/report?store=${order.store_id}&next=${encodeURIComponent(`/orders/${id}`)}`} className="font-semibold underline hover:text-slate-700">
            Report the store
          </Link>
        </p>
      )}
    </div>
  );
}
