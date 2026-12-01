import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { BottomNav, DesktopNav, HeaderSearch } from "@/components/SiteChrome";
import { APP_NAME, isSupabaseConfigured, SITE_URL } from "@/lib/config";
import { createClient, getUser } from "@/lib/supabase/server";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description:
    "An online market where every seller has a store. Find a store, chat with the seller and buy without leaving the app.",
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = isSupabaseConfigured ? await getUser() : null;

  // Badges: unread chat messages, and (for sellers) orders waiting to be confirmed.
  let unreadChats = 0;
  let pendingOrders = 0;
  if (user) {
    const supabase = await createClient();
    const [{ data: chats }, { count }] = await Promise.all([
      supabase
        .from("conversations")
        .select("buyer_id, buyer_unread, seller_unread")
        .or("buyer_unread.gt.0,seller_unread.gt.0"),
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("seller_id", user.id)
        .eq("status", "pending"),
    ]);
    for (const row of chats ?? []) {
      unreadChats += row.buyer_id === user.id ? row.buyer_unread : row.seller_unread;
    }
    pendingOrders = count ?? 0;
  }
  const counts = { signedIn: !!user, unreadChats, pendingOrders };

  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 md:h-16">
            <Logo />
            <Suspense>
              <HeaderSearch className="hidden max-w-xl flex-1 md:block" />
            </Suspense>
            <div className="ml-auto flex items-center gap-2">
              <DesktopNav {...counts} />
              {!user && (
                <Link href="/login" className="btn btn-sm md:hidden">
                  Log in
                </Link>
              )}
            </div>
          </div>
          <Suspense>
            <HeaderSearch phone className="px-4 pb-3 md:hidden" />
          </Suspense>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 md:pb-14 md:pt-8">
          {children}
        </main>

        <footer className="hidden border-t border-slate-200/80 bg-white md:block">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500">
            <div>
              <p className="font-bold text-slate-900">{APP_NAME}</p>
              <p className="mt-1">Every seller has a store. Find yours, chat, and buy.</p>
            </div>
            <nav aria-label="Footer" className="flex gap-6 font-medium">
              <Link href="/search" className="hover:text-slate-900">
                Browse
              </Link>
              <Link href="/sell" className="hover:text-slate-900">
                Sell
              </Link>
              <Link href={user ? "/account" : "/login"} className="hover:text-slate-900">
                {user ? "Account" : "Log in"}
              </Link>
            </nav>
          </div>
        </footer>

        <BottomNav {...counts} />
      </body>
    </html>
  );
}
