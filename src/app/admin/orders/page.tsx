import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { requireAdmin } from "@/lib/admin";
import { formatNaira, one } from "@/lib/config";
import { ORDER_STATUS, orderDate, type OrderStatus } from "@/lib/orders";

export default async function AdminOrders({ searchParams }: PageProps<"/admin/orders">) {
  const params = (await searchParams) as Record<string, string>;
  const status = params.status in ORDER_STATUS ? params.status : "";
  const { supabase } = await requireAdmin("/admin/orders");

  let query = supabase
    .from("orders")
    .select(
      "id, order_no, status, total, created_at, stores(name), buyer:profiles!orders_buyer_id_fkey(full_name)",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (status) query = query.eq("status", status);
  const { data: orders } = await query;

  const filters: [string, string][] = [
    ["", "All"],
    ...Object.entries(ORDER_STATUS).map(([value, info]): [string, string] => [value, info.label]),
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Orders</h1>
      <div className="flex flex-wrap gap-2 text-sm">
        {filters.map(([value, label]) => (
          <Link
            key={label}
            href={value ? `/admin/orders?status=${value}` : "/admin/orders"}
            className={`rounded-full px-3 py-1 font-medium ${
              status === value ? "bg-brand text-white" : "bg-white text-slate-700 ring-1 ring-slate-300"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>
      {orders && orders.length > 0 ? (
        <ul className="card divide-y divide-slate-100">
          {orders.map((order) => (
            <li key={order.id}>
              <Link href={`/orders/${order.id}`} className="block px-4 py-3 text-sm hover:bg-slate-50">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">Order #{order.order_no}</span>
                  <StatusBadge status={order.status as OrderStatus} />
                </span>
                <span className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {one(order.buyer)?.full_name || "Customer"} → {one(order.stores)?.name} ·{" "}
                    {orderDate.format(new Date(order.created_at))}
                  </span>
                  <span className="text-sm font-bold text-brand">{formatNaira(order.total)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card p-6 text-center text-sm text-slate-600">No orders found.</p>
      )}
    </div>
  );
}
