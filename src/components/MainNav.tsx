"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS: Record<string, string> = {
  "/": "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9z",
  "/search": "M10.5 3a7.5 7.5 0 015.9 12.1l4.3 4.3-1.4 1.4-4.3-4.3A7.5 7.5 0 1110.5 3zm0 2a5.5 5.5 0 100 11 5.5 5.5 0 000-11z",
  "/messages": "M4 4h16a1 1 0 011 1v11a1 1 0 01-1 1H9l-5 4V5a1 1 0 011-1z",
  "/orders": "M6 7V6a6 6 0 0112 0v1h3v13a1 1 0 01-1 1H4a1 1 0 01-1-1V7h3zm2 0h8V6a4 4 0 00-8 0v1z",
  "/sell": "M4 4h16l1 5a3 3 0 01-2 2.8V20a1 1 0 01-1 1H6a1 1 0 01-1-1v-8.2A3 3 0 013 9l1-5zm3 9v6h4v-6H7z",
};

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> new</span>
    </span>
  );
}

/** Top-bar links on computers, bottom tab bar on phones. */
export function MainNav({
  signedIn,
  unreadChats,
  pendingOrders,
}: {
  signedIn: boolean;
  unreadChats: number;
  pendingOrders: number;
}) {
  const pathname = usePathname();
  const items = [
    { href: "/", label: "Market", count: 0 },
    { href: "/search", label: "Search", count: 0 },
    { href: "/messages", label: "Chats", count: unreadChats },
    { href: "/orders", label: "Orders", count: pendingOrders },
    { href: "/sell", label: signedIn ? "My store" : "Sell", count: 0 },
  ];
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" || pathname.startsWith("/market") : pathname.startsWith(href);

  return (
    <>
      <div className="hidden items-center gap-1 text-sm sm:flex">
        {items.slice(1).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(item.href) ? "page" : undefined}
            className={`flex items-center gap-1 rounded-lg px-3 py-2 font-medium hover:bg-slate-100 ${
              isActive(item.href) ? "text-brand" : "text-slate-600"
            }`}
          >
            {item.label}
            <Badge count={item.count} />
          </Link>
        ))}
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(item.href) ? "page" : undefined}
            className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
              isActive(item.href) ? "text-brand" : "text-slate-500"
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
              <path fillRule="evenodd" clipRule="evenodd" d={ICONS[item.href]} />
            </svg>
            {item.label}
            <span className="absolute right-[18%] top-1">
              <Badge count={item.count} />
            </span>
          </Link>
        ))}
      </nav>
    </>
  );
}
