"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Home, MessageCircle, Package, Search, Store, User, type LucideIcon } from "lucide-react";

/** Pages where the person is focused on one task: no search bar, no tab bar. */
const FOCUS = [/^\/p\//, /^\/checkout/, /^\/messages\/./, /^\/login/, /^\/register/, /^\/forgot-password/, /^\/account\/password/, /^\/sell\/(products|edit)/, /^\/report/];
const isFocus = (pathname: string) => FOCUS.some((pattern) => pattern.test(pathname));

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> new</span>
    </span>
  );
}

/** The search field in the top bar. */
export function HeaderSearch({ className = "", phone }: { className?: string; phone?: boolean }) {
  const pathname = usePathname();
  const params = useSearchParams();
  // Phones hide it on single-task pages to save room; computers only on sign-in pages.
  const hidden = phone
    ? isFocus(pathname) || pathname.startsWith("/admin")
    : /^\/(login|register|forgot-password)/.test(pathname);
  if (hidden) return null;
  return (
    <form action="/search" role="search" className={className}>
      <label className="relative block">
        <span className="sr-only">Search products and stores</span>
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400"
          aria-hidden
        />
        <input
          key={pathname === "/search" ? (params.get("q") ?? "") : "blank"}
          type="search"
          name="q"
          defaultValue={pathname === "/search" ? (params.get("q") ?? "") : ""}
          placeholder="Search products and stores"
          maxLength={100}
          enterKeyHint="search"
          className="h-11 w-full rounded-full border border-transparent bg-slate-100 pl-10 pr-4 text-[15px] outline-none transition placeholder:text-slate-500 hover:bg-slate-200/70 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100"
        />
      </label>
    </form>
  );
}

type Counts = { signedIn: boolean; unreadChats: number; pendingOrders: number };

function useItems({ signedIn, unreadChats, pendingOrders }: Counts) {
  const pathname = usePathname();
  const items: { href: string; label: string; icon: LucideIcon; count: number; active: boolean }[] = [
    { href: "/", label: "Home", icon: Home, count: 0, active: pathname === "/" || /^\/(market|search|s)\b/.test(pathname) },
    { href: "/messages", label: "Chats", icon: MessageCircle, count: unreadChats, active: pathname.startsWith("/messages") },
    { href: "/orders", label: "Orders", icon: Package, count: pendingOrders, active: pathname.startsWith("/orders") },
    { href: "/sell", label: signedIn ? "My store" : "Sell", icon: Store, count: 0, active: pathname.startsWith("/sell") },
    { href: signedIn ? "/account" : "/login", label: signedIn ? "Account" : "Log in", icon: User, count: 0, active: pathname.startsWith("/account") },
  ];
  return { items, pathname };
}

/** Links in the top bar on tablets and computers. */
export function DesktopNav(props: Counts) {
  const { items } = useItems(props);
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {items.slice(1).map(({ href, label, icon: Icon, count, active }) => (
        <Link
          key={href}
          href={href}
          aria-current={active ? "page" : undefined}
          className={`relative flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition hover:bg-slate-100 ${
            active ? "text-brand-700" : "text-slate-700"
          }`}
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden />
          {label}
          <Badge count={count} />
        </Link>
      ))}
    </nav>
  );
}

/** Tab bar at the bottom of the screen on phones. */
export function BottomNav(props: Counts) {
  const { items, pathname } = useItems(props);
  if (isFocus(pathname)) return null;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-bar backdrop-blur md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {items.map(({ href, label, icon: Icon, count, active }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] font-semibold transition ${
                active ? "text-brand-700" : "text-slate-500"
              }`}
            >
              <span className="relative">
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 1.9} aria-hidden />
                <span className="absolute -right-2.5 -top-1.5">
                  <Badge count={count} />
                </span>
              </span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
