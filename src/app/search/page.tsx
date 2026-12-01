import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, SearchX, SlidersHorizontal, X } from "lucide-react";
import { ProductGrid, type ProductSummary } from "@/components/ProductCard";
import { StoreCard, type StoreSummary } from "@/components/StoreCard";
import { EmptyState } from "@/components/ui/bits";
import { formatNaira, NIGERIAN_STATES } from "@/lib/config";
import { getCategories } from "@/lib/public-data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Search" };

const PAGE_SIZE = 24;
const SORTS = {
  relevance: "Best match",
  newest: "Newest first",
  price_asc: "Price: low to high",
  price_desc: "Price: high to low",
} as const;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

/** "250,000" -> 250000, anything invalid -> null */
function parsePrice(value: string) {
  const amount = Number(value.replace(/[,\s₦]/g, ""));
  return value && Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const params = await searchParams;
  const q = first(params.q).slice(0, 100);
  const category = first(params.category);
  const state = NIGERIAN_STATES.includes(first(params.state)) ? first(params.state) : "";
  const condition = ["new", "used"].includes(first(params.condition))
    ? first(params.condition)
    : "";
  const sort = first(params.sort) in SORTS ? first(params.sort) : "relevance";
  const minPrice = parsePrice(first(params.min));
  const maxPrice = parsePrice(first(params.max));
  const page = Math.min(Math.max(Math.trunc(Number(first(params.page))) || 1, 1), 500);

  const supabase = await createClient();
  const [categories, { data: rows, error }, { data: stores }] = await Promise.all([
    getCategories().catch(() => []),
    // one extra row tells us whether there is a next page
    supabase.rpc("search_products", {
      p_query: q || null,
      p_category: category || null,
      p_min_price: minPrice,
      p_max_price: maxPrice,
      p_state: state || null,
      p_condition: condition || null,
      p_sort: sort,
      p_limit: PAGE_SIZE + 1,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
    // stores whose name matches, shown above the products on the first page
    q.length >= 2 && page === 1
      ? supabase
          .from("stores")
          .select("id, name, slug, description, logo_url, state, city, is_verified, rating_avg, rating_count")
          .ilike("name", `%${q.replace(/[%_\\]/g, "\\$&")}%`)
          .order("is_verified", { ascending: false })
          .limit(3)
      : Promise.resolve({ data: null }),
  ]);

  const products = ((rows ?? []) as ProductSummary[]).slice(0, PAGE_SIZE);
  const hasNext = (rows?.length ?? 0) > PAGE_SIZE;

  const current: Record<string, string> = {
    q,
    category,
    state,
    condition,
    min: minPrice?.toString() ?? "",
    max: maxPrice?.toString() ?? "",
    sort: sort === "relevance" ? "" : sort,
  };
  /** Link to this search with some values changed ("" removes one). */
  function href(changes: Record<string, string>) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...current, ...changes })) {
      if (value) query.set(key, value);
    }
    const text = query.toString();
    return text ? `/search?${text}` : "/search";
  }

  const categoryName = categories?.find((item) => item.slug === category)?.name;
  const active: [string, Record<string, string>][] = [];
  if (categoryName) active.push([categoryName, { category: "" }]);
  if (state) active.push([state, { state: "" }]);
  if (condition) active.push([condition === "new" ? "New" : "Used", { condition: "" }]);
  if (minPrice !== null || maxPrice !== null) {
    active.push([
      `${minPrice !== null ? formatNaira(minPrice) : "₦0"} – ${maxPrice !== null ? formatNaira(maxPrice) : "any"}`,
      { min: "", max: "" },
    ]);
  }

  const filters = (
    <form action="/search" className="space-y-4">
      {q && <input type="hidden" name="q" value={q} />}
      <label className="label">
        Sort by
        <select className="input" name="sort" defaultValue={sort}>
          {Object.entries(SORTS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="label">
        Market section
        <select className="input" name="category" defaultValue={category}>
          <option value="">All sections</option>
          {categories?.map((item) => (
            <option key={item.slug} value={item.slug}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label className="label">
        Seller&apos;s state
        <select className="input" name="state" defaultValue={state}>
          <option value="">All of Nigeria</option>
          {NIGERIAN_STATES.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label className="label">
        Condition
        <select className="input" name="condition" defaultValue={condition}>
          <option value="">New and used</option>
          <option value="new">New</option>
          <option value="used">Used</option>
        </select>
      </label>
      <fieldset>
        <legend className="label">Price (₦)</legend>
        <div className="grid grid-cols-2 gap-2">
          <input
            className="input"
            name="min"
            inputMode="numeric"
            defaultValue={minPrice ?? ""}
            placeholder="Min"
            aria-label="Minimum price"
          />
          <input
            className="input"
            name="max"
            inputMode="numeric"
            defaultValue={maxPrice ?? ""}
            placeholder="Max"
            aria-label="Maximum price"
          />
        </div>
      </fieldset>
      <button className="btn w-full">Show results</button>
    </form>
  );

  return (
    <div className="lg:grid lg:grid-cols-[260px_1fr] lg:gap-8">
      <aside className="hidden lg:block">
        <div className="card sticky top-24 p-5">
          <h2 className="mb-4 flex items-center gap-2 font-bold">
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
            Filters
          </h2>
          {filters}
        </div>
      </aside>

      <div className="min-w-0 space-y-5">
        <div>
          <h1 className="page-title">{q ? <>Results for &ldquo;{q}&rdquo;</> : "Browse the market"}</h1>
          {!error && products.length > 0 && (
            <p className="mt-1 text-sm text-slate-500">
              {hasNext || page > 1
                ? `Page ${page}`
                : `${products.length} ${products.length === 1 ? "product" : "products"}`}
              {sort !== "relevance" && ` · ${SORTS[sort as keyof typeof SORTS]}`}
            </p>
          )}
        </div>

        <details className="card group lg:hidden" open={false}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              Filters and sorting
              {active.length > 0 && (
                <span className="chip bg-brand-600 !px-2 !py-0.5 text-white">{active.length}</span>
              )}
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400 transition group-open:rotate-90" aria-hidden />
          </summary>
          <div className="border-t border-slate-100 p-4">{filters}</div>
        </details>

        {active.length > 0 && (
          <ul className="flex flex-wrap items-center gap-2">
            {active.map(([label, changes]) => (
              <li key={label}>
                <Link href={href(changes)} className="pill gap-1.5 !border-brand-200 !bg-brand-50 !text-brand-800">
                  {label}
                  <X className="h-3.5 w-3.5" aria-hidden />
                  <span className="sr-only">Remove filter</span>
                </Link>
              </li>
            ))}
            <li>
              <Link href={href({ category: "", state: "", condition: "", min: "", max: "" })} className="link text-sm">
                Clear all
              </Link>
            </li>
          </ul>
        )}

        {stores && stores.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">Stores</h2>
            <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {(stores as StoreSummary[]).map((store) => (
                <li key={store.id} className="min-w-0">
                  <StoreCard store={store} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          {stores && stores.length > 0 && (
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">Products</h2>
          )}
          {error ? (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
              Search is not working right now. Please try again.
            </p>
          ) : products.length > 0 ? (
            <div className="[&>ul]:xl:grid-cols-4">
              <ProductGrid products={products} />
            </div>
          ) : (
            <EmptyState
              icon={<SearchX className="h-7 w-7" aria-hidden />}
              title={page > 1 ? "No more products" : "No products found"}
            >
              {page === 1 && (
                <p>
                  Try a shorter or different word
                  {active.length > 0 && ", or clear the filters"}.
                </p>
              )}
            </EmptyState>
          )}
        </section>

        {(page > 1 || hasNext) && (
          <nav aria-label="Pages" className="flex items-center justify-between pt-2">
            {page > 1 ? (
              <Link href={href({ page: page > 2 ? String(page - 1) : "" })} className="btn-outline">
                <ChevronLeft className="h-4 w-4" aria-hidden />
                Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="text-sm font-medium text-slate-500">Page {page}</span>
            {hasNext ? (
              <Link href={href({ page: String(page + 1) })} className="btn-outline">
                Next
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </div>
  );
}
