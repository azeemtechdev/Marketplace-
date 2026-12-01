import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { InstallBridge } from "@/components/InstallApp";
import { Logo } from "@/components/Logo";
import { Nav, NavWithBadges } from "@/components/NavWithBadges";
import { HeaderSearch } from "@/components/SiteChrome";
import { cookies } from "next/headers";
import { APP_NAME, isSupabaseConfigured, SITE_URL, SUPABASE_URL } from "@/lib/config";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description:
    "An online market where every seller has a store. Find a store, chat with the seller and buy without leaving the app.",
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // A quick look at the cookies (no network) tells us whether someone is
  // probably signed in, so the navigation can be drawn straight away. The
  // real check and the badges follow in <NavWithBadges />.
  const probablySignedIn =
    isSupabaseConfigured &&
    (await cookies()).getAll().some((cookie) => /^sb-.+-auth-token/.test(cookie.name));
  const supabaseOrigin = isSupabaseConfigured ? new URL(SUPABASE_URL).origin : null;

  const nav = (part: "top" | "bottom") => {
    const quick = <Nav part={part} signedIn={probablySignedIn} unreadChats={0} pendingOrders={0} />;
    return isSupabaseConfigured ? (
      <Suspense fallback={quick}>
        <NavWithBadges part={part} />
      </Suspense>
    ) : (
      quick
    );
  };

  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
      <head>
        {/* open the connection to photo storage early, so pictures start sooner */}
        {supabaseOrigin && <link rel="preconnect" href={supabaseOrigin} crossOrigin="" />}
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 md:h-16">
            <Logo />
            <Suspense>
              <HeaderSearch className="hidden max-w-xl flex-1 md:block" />
            </Suspense>
            <div className="ml-auto flex items-center gap-2">
              {nav("top")}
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
              <Link href="/help" className="hover:text-slate-900">
                Help
              </Link>
              <Link href="/terms" className="hover:text-slate-900">
                Terms
              </Link>
              <Link href="/privacy" className="hover:text-slate-900">
                Privacy
              </Link>
              <Link href={probablySignedIn ? "/account" : "/login"} className="hover:text-slate-900">
                {probablySignedIn ? "Account" : "Log in"}
              </Link>
            </nav>
          </div>
        </footer>

        {nav("bottom")}
        <InstallBridge />
      </body>
    </html>
  );
}
