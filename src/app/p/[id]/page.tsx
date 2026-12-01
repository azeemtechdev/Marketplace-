import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChatButton } from "@/components/ChatButton";
import { APP_NAME, formatNaira } from "@/lib/config";
import { createClient, getUser } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getProduct(id: string) {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select(
      "id, name, description, price, condition, stock, images, is_active, stores(id, owner_id, name, slug, is_verified, state, city, rating_avg, rating_count)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const store = Array.isArray(data.stores) ? data.stores[0] : data.stores;
  return store ? { ...data, store } : null;
}

export async function generateMetadata({ params }: PageProps<"/p/[id]">): Promise<Metadata> {
  const product = await getProduct((await params).id);
  if (!product) return { title: "Product not found" };
  const description = `${formatNaira(product.price)} at ${product.store.name} on ${APP_NAME}`;
  return {
    title: product.name,
    description,
    openGraph: {
      title: product.name,
      description,
      url: `/p/${product.id}`,
      images: product.images?.[0] ? [product.images[0]] : undefined,
    },
  };
}

export default async function ProductPage({ params }: PageProps<"/p/[id]">) {
  const [product, user] = await Promise.all([getProduct((await params).id), getUser()]);
  if (!product) notFound();

  const { store } = product;
  const images = (product.images ?? []) as string[];
  const isOwner = user?.id === store.owner_id;
  const registerHref = `/register?ref=${store.slug}&next=${encodeURIComponent(`/p/${product.id}`)}`;

  return (
    <div className="space-y-4">
      <Link href={`/s/${store.slug}`} className="text-sm text-brand hover:underline">
        ← {store.name}
      </Link>

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-label="Photos">
          {images.length > 0 ? (
            <ul className="flex snap-x snap-mandatory gap-2 overflow-x-auto rounded-xl">
              {images.map((url, index) => (
                <li
                  key={url}
                  className={`aspect-square shrink-0 snap-center overflow-hidden rounded-xl bg-slate-100 ${
                    images.length > 1 ? "w-[88%]" : "w-full"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={index === 0 ? product.name : `${product.name}, photo ${index + 1}`}
                    className="h-full w-full object-cover"
                    loading={index === 0 ? "eager" : "lazy"}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex aspect-square items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500">
              No photo yet
            </div>
          )}
          {images.length > 1 && (
            <p className="mt-1 text-center text-xs text-slate-500">
              Swipe to see {images.length} photos
            </p>
          )}
        </section>

        <section className="space-y-4">
          <div>
            <h1 className="text-2xl font-bold">{product.name}</h1>
            <p className="mt-1 text-2xl font-bold text-brand">{formatNaira(product.price)}</p>
            <p className="mt-1 text-sm text-slate-600">
              {product.condition === "used" ? "Used" : "New"} ·{" "}
              {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
            </p>
            {!product.is_active && (
              <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                This product is hidden from buyers.
              </p>
            )}
          </div>

          <div>
            {isOwner ? (
              <Link href={`/sell/products/${product.id}`} className="btn-outline">
                Edit product
              </Link>
            ) : user ? (
              <div className="flex flex-wrap gap-2">
                {product.is_active && product.stock > 0 && (
                  <Link href={`/checkout?product=${product.id}`} className="btn">
                    Order now
                  </Link>
                )}
                <ChatButton
                  storeId={store.id}
                  productId={product.id}
                  back={`/p/${product.id}`}
                  label="Chat with seller"
                  outline
                />
              </div>
            ) : (
              <Link href={registerHref} className="btn">
                Register to chat and buy
              </Link>
            )}
          </div>

          <Link href={`/s/${store.slug}`} className="card block p-4 hover:border-brand">
            <p className="text-xs text-slate-500">Sold by</p>
            <p className="flex items-center gap-2 font-semibold">
              {store.name}
              {store.is_verified && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                  Verified
                </span>
              )}
            </p>
            <p className="text-xs text-slate-500">
              {[store.city, store.state].filter(Boolean).join(", ") || "Nigeria"}
              {store.rating_count > 0 &&
                ` · ★ ${Number(store.rating_avg).toFixed(1)} (${store.rating_count})`}
            </p>
          </Link>

          {product.description && (
            <div>
              <h2 className="font-semibold">Description</h2>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-700">
                {product.description}
              </p>
            </div>
          )}
          {!isOwner && (
            <p className="text-xs text-slate-500">
              <Link
                href={`/report?product=${product.id}&next=${encodeURIComponent(`/p/${product.id}`)}`}
                className="hover:underline"
              >
                Report this product
              </Link>
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
