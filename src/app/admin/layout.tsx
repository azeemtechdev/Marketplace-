import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Admin" };

const TABS = [
  ["/admin", "Overview"],
  ["/admin/reports", "Reports"],
  ["/admin/stores", "Stores"],
  ["/admin/orders", "Orders"],
  ["/admin/categories", "Sections"],
];

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  return (
    <div className="space-y-4">
      <nav aria-label="Admin" className="card flex gap-1 overflow-x-auto p-1 text-sm">
        {TABS.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="shrink-0 rounded-lg px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100"
          >
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
