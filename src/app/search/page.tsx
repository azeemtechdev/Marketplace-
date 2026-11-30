import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard, type ProductSummary } from "@/components/ProductCard";
import { StoreCard, type StoreSummary } from "@/components/StoreCard";
import { NIGERIAN_STATES } from "@/lib/config";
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
  const [{ data: categories }, { data: rows, error }, { data: stores }] = await Promise.all([
    supabase.from("categories").select("name, slug").order("sort_order"),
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
          .select("id, name, slug, description, state, city, is_verified, rating_avg, rating_count")
          .ilike("name", `%${q.replace(/[%_\\]/g, "\\$&")}%`)
          .order("is_verified", { ascending: false })
          .limit(3)
      : Promise.resolve({ data: null }),
  ]);

  const products = ((rows ?? []) as ProductSummary[]).slice(0, PAGE_SIZE);
  const hasNext = (rows?.length ?? 0) > PAGE_SIZE;
  const filterCount = [category, state, condition, minPrice !== null, maxPrice !== null].filter(
    Boolean,
  ).length;

  function pageHref(target: number) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({
      q,
      category,
      state,
      condition,
      min: minPrice?.toString() ?? "",
      max: maxPrice?.toString() ?? "",
      sort: sort === "relevance" ? "" : sort,
      page: target > 1 ? String(target) : "",
    })) {
      if (value) query.set(key, value);
    }
    return `/search?${query}`;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{q ? `Results for "${q}"` : "Search the market"}</h1>

      <form action="/search" role="search" className="card space-y-3 p-4">
        <div className="flex gap-2">
          <input
            className="input !mt-0"
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search products or stores"
            aria-label="Search products or stores"
            maxLength={100}
          />
          <button className="btn shrink-0">Search</button>
        </div>

        <details open={filterCount > 0 || sort !== "relevance"}>
          <summary className="cursor-pointer text-sm font-medium text-brand">
            Filters and sorting{filterCount > 0 && ` (${filterCount})`}
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
            <label className="label col-span-2 md:col-span-1">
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
            <label className="label">
              Min price (₦)
              <input
                className="input"
                name="min"
                inputMode="numeric"
                defaultValue={minPrice ?? ""}
                placeholder="0"
              />
            </label>
            <label className="label">
              Max price (₦)
              <input
                className="input"
                name="max"
                inputMode="numeric"
                defaultValue={maxPrice ?? ""}
                placeholder="Any"
              />
            </label>
            <label className="label col-span-2 md:col-span-1">
              Sort by
              <select className="input" name="sort" defaultValue={sort}>
                {Object.entries(SORTS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-3 flex gap-2">
            <button className="btn">Apply</button>
            <Link href={q ? `/search?q=${encodeURIComponent(q)}` : "/search"} className="btn-outline">
              Clear filters
            </Link>
          </div>
        </details>
      </form>

      {stores && stores.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">Stores</h2>
          <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {(stores as StoreSummary[]).map((store) => (
              <li key={store.id}>
                <StoreCard store={store} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-lg font-semibold">Products</h2>
        {error ? (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
            Search is not working right now. Please try again.
          </p>
        ) : products.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {products.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="card p-6 text-center text-sm text-slate-600">
            <p className="font-medium text-slate-800">
              {page > 1 ? "No more products." : "No products found."}
            </p>
            {page === 1 && (
              <p className="mt-1">
                Try a shorter or different word
                {filterCount > 0 && ", or clear the filters"}.
              </p>
            )}
          </div>
        )}
      </section>

      {(page > 1 || hasNext) && (
        <nav aria-label="Pages" className="flex items-center justify-between">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="btn-outline">
              ← Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-slate-500">Page {page}</span>
          {hasNext ? (
            <Link href={pageHref(page + 1)} className="btn-outline">
              Next →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
