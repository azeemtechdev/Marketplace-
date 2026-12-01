"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/admin", "Overview"],
  ["/admin/reports", "Reports"],
  ["/admin/stores", "Stores"],
  ["/admin/orders", "Orders"],
  ["/admin/categories", "Sections"],
  ["/admin/emails", "Emails"],
];

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="rail !gap-1 !pb-0">
      {TABS.map(([href, label]) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`pill shrink-0 font-semibold ${active ? "pill-active" : ""}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
