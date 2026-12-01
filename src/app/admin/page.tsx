import Link from "next/link";
import { requireAdmin } from "@/lib/admin";

export default async function AdminHome() {
  const { supabase } = await requireAdmin();
  const count = async (table: string, filter?: [string, string | boolean]) => {
    let query = supabase.from(table).select("id", { count: "exact", head: true });
    if (filter) query = query.eq(filter[0], filter[1]);
    return (await query).count ?? 0;
  };
  const [openReports, unverified, suspended, stores, users, products, pendingOrders, orders] =
    await Promise.all([
      count("reports", ["status", "open"]),
      count("stores", ["is_verified", false]),
      count("stores", ["status", "suspended"]),
      count("stores"),
      count("profiles"),
      count("products"),
      count("orders", ["status", "pending"]),
      count("orders"),
    ]);

  const tiles: [string, number, string, string?][] = [
    ["Open reports", openReports, "/admin/reports", openReports > 0 ? "text-red-700" : undefined],
    ["Stores waiting to be verified", unverified, "/admin/stores?show=unverified"],
    ["Suspended stores", suspended, "/admin/stores?show=suspended"],
    ["All stores", stores, "/admin/stores"],
    ["Orders waiting for sellers", pendingOrders, "/admin/orders?status=pending"],
    ["All orders", orders, "/admin/orders"],
    ["Products", products, "/search"],
    ["Registered users", users, "/admin"],
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Admin</h1>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, value, href, tone]) => (
          <li key={label}>
            <Link href={href} className="card block h-full p-4 hover:border-brand">
              <span className={`block text-2xl font-bold ${tone ?? "text-slate-900"}`}>
                {value.toLocaleString("en-NG")}
              </span>
              <span className="text-sm text-slate-600">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
