import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, ImageOff, Package } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/ui/bits";
import { formatNaira, one, thumbUrl } from "@/lib/config";
import { orderDate, type OrderStatus } from "@/lib/orders";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Orders" };

// /orders            -> things I bought
// /orders?view=sales -> orders customers placed in my store
export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const wantsSales = (await searchParams).view === "sales";
  const supabase = await createClient();
  const auth = { user: await getUser() };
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
      "id, order_no, status, total, created_at, stores(name), buyer:profiles!orders_buyer_id_fkey(full_name), order_items(product_id, product_name, quantity)",
    )
    .eq(sales ? "seller_id" : "buyer_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);

  // Photos for the first product of each order.
  const productIds = [
    ...new Set(
      (orders ?? [])
        .map((order) => order.order_items?.[0]?.product_id)
        .filter((id): id is string => !!id),
    ),
  ];
  const { data: photos } = productIds.length
    ? await supabase.from("products").select("id, images").in("id", productIds)
    : { data: [] };
  const photoOf = new Map((photos ?? []).map((row) => [row.id, row.images?.[0] as string | undefined]));

  const tab = (active: boolean) =>
    `flex-1 rounded-xl px-3 py-2.5 text-center text-sm font-bold transition ${
      active ? "bg-white text-slate-900 shadow-card" : "text-slate-500 hover:text-slate-900"
    }`;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="page-title">Orders</h1>

      {store && (
        <nav className="flex gap-1 rounded-2xl bg-slate-100 p-1" aria-label="Order type">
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
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          Could not load your orders. Please try again.
        </p>
      ) : orders && orders.length > 0 ? (
        <ul className="space-y-3">
          {orders.map((order) => {
            const items = order.order_items ?? [];
            const photo = photoOf.get(items[0]?.product_id ?? "");
            const summary = items
              .map((item) => `${item.quantity} × ${item.product_name}`)
              .join(", ");
            return (
              <li key={order.id}>
                <Link href={`/orders/${order.id}`} className="card card-hover flex items-center gap-3.5 p-3.5">
                  <span className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-300">
                    {photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={thumbUrl(photo)} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <ImageOff className="h-6 w-6" strokeWidth={1.5} aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <StatusBadge status={order.status as OrderStatus} />
                      <span className="text-xs text-slate-400">#{order.order_no}</span>
                    </span>
                    <span className="mt-1.5 block truncate text-sm font-semibold">{summary}</span>
                    <span className="mt-0.5 flex items-baseline justify-between gap-2">
                      <span className="truncate text-xs text-slate-500">
                        {sales
                          ? one(order.buyer)?.full_name || "Customer"
                          : (one(order.stores)?.name ?? "Store")}{" "}
                        · {orderDate.format(new Date(order.created_at))}
                      </span>
                      <span className="shrink-0 font-extrabold tracking-tight">
                        {formatNaira(order.total)}
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="hidden h-5 w-5 shrink-0 text-slate-300 sm:block" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          icon={<Package className="h-7 w-7" aria-hidden />}
          title={sales ? "No customer orders yet" : "No orders yet"}
        >
          {sales ? (
            <p>Share your store link to bring in customers.</p>
          ) : (
            <>
              <p>When you order something, you can follow it here.</p>
              <Link href="/search" className="btn mt-4">
                Browse the market
              </Link>
            </>
          )}
        </EmptyState>
      )}
    </div>
  );
}
