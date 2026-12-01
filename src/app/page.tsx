import Link from "next/link";
import { ArrowRight, Banknote, MessageCircle, ShieldCheck, Store } from "lucide-react";
import { ProductCard, type ProductSummary } from "@/components/ProductCard";
import { StoreCard, type StoreSummary } from "@/components/StoreCard";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { SectionHeader } from "@/components/ui/bits";
import { APP_NAME, isSupabaseConfigured } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  if (!isSupabaseConfigured) return <SetupNeeded />;

  const supabase = await createClient();
  const [{ data: categories, error }, { data: latest }, { data: stores }] = await Promise.all([
    supabase.from("categories").select("id, name, slug, icon").order("sort_order"),
    supabase.rpc("search_products", { p_sort: "newest", p_limit: 10 }),
    supabase
      .from("stores")
      .select("id, name, slug, description, logo_url, state, city, is_verified, rating_avg, rating_count")
      .order("is_verified", { ascending: false })
      .order("rating_count", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(6),
  ]);
  const products = (latest ?? []) as ProductSummary[];

  return (
    <div className="space-y-10 md:space-y-14">
      {/* ---------- welcome ---------- */}
      <section className="relative overflow-hidden rounded-3xl bg-brand-900 text-white">
        <div className="pattern-dots absolute inset-0" aria-hidden />
        <div
          aria-hidden
          className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-500/40 blur-3xl"
        />
        <div
          aria-hidden
          className="absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-gold-400/20 blur-3xl"
        />
        <div
          aria-hidden
          className="absolute right-12 top-1/2 hidden -translate-y-1/2 rotate-6 grid-cols-3 gap-4 lg:grid"
        >
          {["gadgets", "furniture", "electronics", "fashion", "building-materials", "auto"].map(
            (slug, index) => (
              <span
                key={slug}
                className={`flex h-24 w-24 items-center justify-center rounded-3xl bg-white/10 text-white ring-1 ring-white/15 backdrop-blur ${
                  index % 2 ? "translate-y-6" : ""
                } ${index === 1 ? "bg-gold-400/90 !text-brand-950" : ""}`}
              >
                <CategoryIcon slug={slug} className="h-10 w-10" />
              </span>
            ),
          )}
        </div>
        <div className="relative px-6 py-9 sm:px-10 sm:py-14 md:max-w-2xl">
          <p className="chip bg-white/10 text-gold-300 ring-1 ring-white/15">
            <Store className="h-3.5 w-3.5" aria-hidden />
            The whole market, one app
          </p>
          <h1 className="mt-4 text-[32px] font-extrabold leading-[1.1] tracking-tight sm:text-5xl">
            Walk in. Find the store.
            <span className="text-gold-300"> Buy with confidence.</span>
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-brand-100 sm:text-base">
            Thousands of things to buy from real sellers near you. Chat with the
            seller, agree a price and order, all without leaving {APP_NAME}.
          </p>
          <div className="mt-7 grid grid-cols-2 gap-3 sm:flex">
            <Link href="/search" className="btn-gold btn-lg !px-4 sm:!px-6">
              Start shopping
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href="/sell"
              className="btn-ghost btn-lg !px-4 text-white ring-1 ring-white/25 hover:bg-white/10 sm:!px-6"
            >
              Open your store
            </Link>
          </div>
        </div>
      </section>

      {/* ---------- why buy here ---------- */}
      <ul className="rail sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0">
        {[
          [ShieldCheck, "Verified sellers", "Look for the badge on stores we have checked."],
          [MessageCircle, "Chat before you pay", "Ask questions and agree a price in the app."],
          [Banknote, "Pay on delivery", "Or pay by transfer. You choose with the seller."],
        ].map(([Icon, title, text]) => (
          <li
            key={title as string}
            className="flex w-[78%] shrink-0 snap-start items-center gap-3 rounded-2xl bg-white px-4 py-3.5 ring-1 ring-slate-200/80 sm:w-auto"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-bold text-slate-900">{title as string}</span>
              <span className="block text-[13px] leading-snug text-slate-500">{text as string}</span>
            </span>
          </li>
        ))}
      </ul>

      {/* ---------- sections of the market ---------- */}
      <section>
        <SectionHeader title="Shop by section" />
        {error ? (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
            Could not load the market sections. Check that the database
            migrations have been run (see supabase/README.md).
          </p>
        ) : (
          <ul className="grid grid-cols-4 gap-x-2 gap-y-5 sm:grid-cols-6 lg:grid-cols-8">
            {categories?.map((category) => (
              <li key={category.id}>
                <Link href={`/market/${category.slug}`} className="group flex flex-col items-center gap-2 text-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-brand-700 shadow-card ring-1 ring-slate-200/80 transition duration-200 group-hover:-translate-y-0.5 group-hover:bg-brand-600 group-hover:text-white group-hover:shadow-lift">
                    <CategoryIcon slug={category.slug} emoji={category.icon} className="h-7 w-7" />
                  </span>
                  <span className="line-clamp-2 text-xs font-semibold leading-tight text-slate-700">
                    {category.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ---------- newest products ---------- */}
      {products.length > 0 && (
        <section>
          <SectionHeader title="Fresh in the market" href="/search?sort=newest" />
          <ul className="rail lg:grid lg:grid-cols-5 lg:gap-4 lg:overflow-visible">
            {products.map((product) => (
              <li key={product.id} className="w-[44%] shrink-0 snap-start sm:w-[30%] lg:w-auto">
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------- stores ---------- */}
      {stores && stores.length > 0 && (
        <section>
          <SectionHeader title="Stores to visit" />
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(stores as StoreSummary[]).map((store) => (
              <li key={store.id} className="min-w-0">
                <StoreCard store={store} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------- sellers ---------- */}
      <section className="flex flex-col items-start gap-5 rounded-3xl bg-gold-100 px-6 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-10">
        <div>
          <h2 className="text-2xl font-extrabold text-brand-950">Do you sell something?</h2>
          <p className="mt-1.5 max-w-md text-[15px] leading-relaxed text-brand-900/80">
            Open your store in two minutes and get your own link to share on
            WhatsApp. It is free.
          </p>
        </div>
        <Link href="/sell" className="btn btn-lg shrink-0">
          Open your store
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </section>
    </div>
  );
}

function SetupNeeded() {
  return (
    <div className="card mx-auto max-w-xl space-y-3 p-6">
      <h1 className="text-xl font-bold">Almost there: connect the database</h1>
      <p className="text-sm text-slate-600">
        The app is running, but it is not connected to Supabase yet.
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
        <li>
          Follow <code>supabase/README.md</code> to create the project and run
          the migrations.
        </li>
        <li>
          Copy <code>.env.example</code> to <code>.env.local</code> and fill in
          your project URL and anon key.
        </li>
        <li>
          Stop and restart <code>npm run dev</code>.
        </li>
      </ol>
    </div>
  );
}
