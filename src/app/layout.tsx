import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { MainNav } from "@/components/MainNav";
import { APP_NAME, isSupabaseConfigured, SITE_URL } from "@/lib/config";
import { createClient, getUser } from "@/lib/supabase/server";
import { signOut } from "./actions";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description:
    "An online market where every seller has a store. Find a store, chat with the seller and buy without leaving the app.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = isSupabaseConfigured ? await getUser() : null;

  // Badges: unread chat messages, and (for sellers) orders waiting to be confirmed.
  let unreadChats = 0;
  let pendingOrders = 0;
  let isAdmin = false;
  if (user) {
    const supabase = await createClient();
    const [{ data: chats }, { count }, { data: profile }] = await Promise.all([
      supabase
        .from("conversations")
        .select("buyer_id, buyer_unread, seller_unread")
        .or("buyer_unread.gt.0,seller_unread.gt.0"),
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("seller_id", user.id)
        .eq("status", "pending"),
      supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    ]);
    isAdmin = profile?.role === "admin";
    for (const row of chats ?? []) {
      unreadChats += row.buyer_id === user.id ? row.buyer_unread : row.seller_unread;
    }
    pendingOrders = count ?? 0;
  }

  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
            <Link href="/" className="text-lg font-bold text-brand">
              {APP_NAME}
            </Link>
            <div className="flex items-center gap-2">
              <MainNav
                signedIn={!!user}
                unreadChats={unreadChats}
                pendingOrders={pendingOrders}
              />
              {!user && (
                <Link href="/login" className="btn !py-2">
                  Log in
                </Link>
              )}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
        <footer className="border-t border-slate-200 py-6 pb-24 text-center text-xs text-slate-500 sm:pb-6">
          © {APP_NAME}
          {isAdmin && (
            <Link href="/admin" className="ml-3 font-semibold text-brand underline">
              Admin
            </Link>
          )}
          {user && (
            <form action={signOut} className="mt-2">
              <button className="font-medium text-slate-600 underline hover:text-slate-900">
                Log out
              </button>
            </form>
          )}
        </footer>
      </body>
    </html>
  );
}
