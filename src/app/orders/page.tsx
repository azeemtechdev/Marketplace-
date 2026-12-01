import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { StatusBadge } from "@/components/StatusBadge";
import { formatNaira, one } from "@/lib/config";
import { orderDate, type OrderStatus } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Orders" };

// /orders            -> things I bought
// /orders?view=sales -> orders customers placed in my store
export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const wantsSales = (await searchParams).view === "sales";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/orders");
  const userId = auth.user.id;

  const { data: store } = await supabase
    .from("stores")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  const sales = wantsSales && !!store;

  const { data: orders, error } = await supabase
    .from("orders")
    .select(
      "id, order_no, status, total, created_at, stores(name), buyer:profiles!orders_buyer_id_fkey(full_name), order_items(product_name, quantity)",
    )
    .eq(sales ? "seller_id" : "buyer_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);

  const tab = (active: boolean) =>
    `flex-1 rounded-lg px-3 py-2 text-center text-sm font-semibold ${
      active ? "bg-brand text-white" : "text-slate-700 hover:bg-slate-100"
    }`;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">Orders</h1>

      {store && (
        <nav className="card flex gap-1 p-1" aria-label="Order type">
          <Link href="/orders" className={tab(!sales)} aria-current={!sales ? "page" : undefined}>
            My purchases
          </Link>
          <Link
            href="/orders?view=sales"
            className={tab(sales)}
            aria-current={sales ? "page" : undefined}
          >
            Store orders
          </Link>
        </nav>
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          Could not load your orders. Please try again.
        </p>
      ) : orders && orders.length > 0 ? (
        <ul className="space-y-3">
          {orders.map((order) => {
            const items = order.order_items ?? [];
            const summary = items
              .map((item) => `${item.quantity} × ${item.product_name}`)
              .join(", ");
            return (
              <li key={order.id}>
                <Link href={`/orders/${order.id}`} className="card block p-4 hover:border-brand">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">Order #{order.order_no}</span>
                    <StatusBadge status={order.status as OrderStatus} />
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-700">{summary}</p>
                  <p className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {sales
                        ? `From ${one(order.buyer)?.full_name || "a customer"}`
                        : (one(order.stores)?.name ?? "Store")}{" "}
                      · {orderDate.format(new Date(order.created_at))}
                    </span>
                    <span className="text-sm font-bold text-brand">{formatNaira(order.total)}</span>
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="card p-6 text-center text-sm text-slate-600">
          <p className="font-medium text-slate-800">
            {sales ? "No customer orders yet." : "You have not ordered anything yet."}
          </p>
          {sales ? (
            <p className="mt-1">Share your store link to bring in customers.</p>
          ) : (
            <Link href="/search" className="btn mt-3">
              Browse the market
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
