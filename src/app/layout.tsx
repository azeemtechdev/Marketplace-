import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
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

  // Unread chat messages, shown as a badge in the top bar.
  let unread = 0;
  if (user) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("conversations")
      .select("buyer_id, buyer_unread, seller_unread")
      .or("buyer_unread.gt.0,seller_unread.gt.0");
    for (const row of data ?? []) {
      unread += row.buyer_id === user.id ? row.buyer_unread : row.seller_unread;
    }
  }

  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-slate-200 bg-white">
          <nav className="mx-auto flex max-w-5xl items-center justify-between gap-1 px-3 py-3 sm:gap-3 sm:px-4">
            <Link href="/" className="text-base font-bold text-brand sm:text-lg">
              {APP_NAME}
            </Link>
            <div className="flex items-center gap-0.5 whitespace-nowrap text-sm sm:gap-2">
              <Link
                href="/search"
                className="px-2 py-2 font-medium text-slate-600 hover:text-slate-900"
              >
                Search
              </Link>
              {user && (
                <Link
                  href="/messages"
                  className="px-2 py-2 font-medium text-slate-600 hover:text-slate-900"
                >
                  Chats
                  {unread > 0 && (
                    <span className="ml-1 rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-bold text-white">
                      {unread > 99 ? "99+" : unread}
                      <span className="sr-only"> unread</span>
                    </span>
                  )}
                </Link>
              )}
              <Link href="/sell" className="btn-outline !px-3 !py-2">
                {user ? "My store" : "Sell"}
              </Link>
              {!user && (
                <Link href="/login" className="btn !px-3 !py-2">
                  Log in
                </Link>
              )}
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
        <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
          © {APP_NAME}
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
