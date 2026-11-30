import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { APP_NAME, formatNaira } from "@/lib/config";
import { createClient, getUser } from "@/lib/supabase/server";

// The public page behind every store's shareable link: /s/<slug>

async function getStore(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("stores")
    .select(
      "id, owner_id, name, slug, description, logo_url, state, city, is_verified, rating_avg, rating_count, categories(name, slug)",
    )
    .eq("slug", slug.toLowerCase())
    .maybeSingle();
  return data;
}

export async function generateMetadata({
  params,
}: PageProps<"/s/[slug]">): Promise<Metadata> {
  const store = await getStore((await params).slug);
  if (!store) return { title: "Store not found" };
  const description =
    store.description || `Shop from ${store.name} on ${APP_NAME} and chat with the seller.`;
  // This is what WhatsApp shows as the link preview.
  return {
    title: store.name,
    description,
    openGraph: {
      title: `${store.name} on ${APP_NAME}`,
      description,
      url: `/s/${store.slug}`,
      images: store.logo_url ? [store.logo_url] : undefined,
    },
  };
}

export default async function StorePage({ params }: PageProps<"/s/[slug]">) {
  const store = await getStore((await params).slug);
  if (!store) notFound();

  const supabase = await createClient();
  const [{ data: products }, user] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, price, condition, stock, images")
      .eq("store_id", store.id)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(60),
    getUser(),
  ]);

  const category = Array.isArray(store.categories) ? store.categories[0] : store.categories;
  const isOwner = user?.id === store.owner_id;
  const here = `/s/${store.slug}`;
  const registerHref = `/register?ref=${store.slug}&next=${encodeURIComponent(here)}`;

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">{store.name}</h1>
          {store.is_verified && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
              Verified
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {category && (
            <Link href={`/market/${category.slug}`} className="text-brand hover:underline">
              {category.name}
            </Link>
          )}
          {" · "}
          {[store.city, store.state].filter(Boolean).join(", ") || "Nigeria"}
          {store.rating_count > 0 &&
            ` · ★ ${Number(store.rating_avg).toFixed(1)} (${store.rating_count})`}
        </p>
        {store.description && (
          <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{store.description}</p>
        )}
        <div className="mt-4">
          {isOwner ? (
            <Link href="/sell" className="btn-outline">
              Manage my store
            </Link>
          ) : user ? (
            <p className="text-sm text-slate-500">
              Chat with this seller is coming in the next update.
            </p>
          ) : (
            <Link href={registerHref} className="btn">
              Register to chat and buy
            </Link>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Products</h2>
        {products && products.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {products.map((product) => (
              <li key={product.id} className="card overflow-hidden">
                <div className="aspect-square bg-slate-100">
                  {product.images?.[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.images[0]}
                      alt={product.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  )}
                </div>
                <div className="p-3">
                  <p className="line-clamp-2 text-sm font-medium">{product.name}</p>
                  <p className="mt-1 font-bold text-brand">{formatNaira(product.price)}</p>
                  <p className="text-xs text-slate-500">
                    {product.condition === "used" ? "Used" : "New"}
                    {product.stock === 0 && " · Out of stock"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card p-6 text-center text-slate-600">
            This store has not listed any products yet.
          </p>
        )}
      </section>
    </div>
  );
}
