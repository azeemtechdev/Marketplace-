import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { APP_NAME, isSupabaseConfigured, SITE_URL } from "@/lib/config";
import { getUser } from "@/lib/supabase/server";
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

  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-slate-200 bg-white">
          <nav className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
            <Link href="/" className="text-lg font-bold text-brand">
              {APP_NAME}
            </Link>
            <div className="flex items-center gap-2 text-sm">
              <Link
                href="/search"
                className="px-2 py-2 font-medium text-slate-600 hover:text-slate-900"
              >
                Search
              </Link>
              <Link href="/sell" className="btn-outline !py-2">
                {user ? "My store" : "Sell"}
              </Link>
              {user ? (
                <form action={signOut}>
                  <button className="px-2 py-2 font-medium text-slate-600 hover:text-slate-900">
                    Log out
                  </button>
                </form>
              ) : (
                <Link href="/login" className="btn !py-2">
                  Log in
                </Link>
              )}
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
        <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
          © {APP_NAME}
        </footer>
      </body>
    </html>
  );
}
