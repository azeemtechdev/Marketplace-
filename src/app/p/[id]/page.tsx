import type { Metadata } from "next";
import { cache, Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Banknote, ChevronRight, EyeOff, Flag, Pencil, ShieldCheck, Truck } from "lucide-react";
import { ChatButton } from "@/components/ChatButton";
import { ProductCard, type ProductSummary } from "@/components/ProductCard";
import { ProductGallery } from "@/components/ProductGallery";
import { ShareButton } from "@/components/ShareButton";
import { Avatar } from "@/components/ui/Avatar";
import { Rating, SectionHeader, VerifiedBadge } from "@/components/ui/bits";
import { APP_NAME, formatNaira, one, SITE_URL, UUID } from "@/lib/config";
import { createClient, getUser } from "@/lib/supabase/server";

// cache(): the page and its title share one database request
const getProduct = cache(async (id: string) => {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select(
      "id, name, description, price, condition, stock, images, is_active, stores(id, owner_id, name, slug, logo_url, is_verified, state, city, rating_avg, rating_count, categories(name, slug))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const store = one(data.stores);
  return store ? { ...data, store } : null;
});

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
  const category = one(store.categories);
  const isOwner = user?.id === store.owner_id;
  const here = `/p/${product.id}`;
  const canOrder = product.is_active && product.stock > 0;
  const checkout = `/checkout?product=${product.id}`;
  const registerHref = `/register?ref=${store.slug}&next=${encodeURIComponent(canOrder ? checkout : here)}`;
  const place = [store.city, store.state].filter(Boolean).join(", ");

  /** The main buttons; shown beside the photos on computers and pinned to the bottom on phones. */
  const actions = (compact: boolean) =>
    isOwner ? (
      <Link href={`/sell/products/${product.id}`} className={`btn-outline ${compact ? "flex-1" : "btn-lg w-full"}`}>
        <Pencil className="h-[18px] w-[18px]" aria-hidden />
        Edit product
      </Link>
    ) : user ? (
      <>
        <ChatButton
          storeId={store.id}
          productId={product.id}
          back={here}
          label={compact && canOrder ? "Chat" : "Chat with seller"}
          outline={canOrder}
          className={compact ? "w-full" : "btn-lg w-full"}
          formClassName={canOrder && compact ? "" : "flex-1"}
        />
        {canOrder && (
          <Link href={checkout} className={`btn flex-1 ${compact ? "" : "btn-lg"}`}>
            Order now
          </Link>
        )}
      </>
    ) : (
      <Link href={registerHref} className={`btn flex-1 ${compact ? "" : "btn-lg"}`}>
        {canOrder ? "Sign up to order" : "Sign up to chat with seller"}
      </Link>
    );

  return (
    <div className="flex flex-col gap-10 pb-4">
      <nav aria-label="Breadcrumb" className="-mb-6 flex items-center gap-1 overflow-hidden text-sm text-slate-500">
        <Link href="/" className="shrink-0 hover:text-slate-900">
          Market
        </Link>
        {category && (
          <>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <Link href={`/market/${category.slug}`} className="shrink-0 hover:text-slate-900">
              {category.name}
            </Link>
          </>
        )}
        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <Link href={`/s/${store.slug}`} className="truncate hover:text-slate-900">
          {store.name}
        </Link>
      </nav>

      <div className="grid gap-6 md:grid-cols-2 md:gap-10">
        <div className="md:sticky md:top-24 md:self-start">
          <ProductGallery images={images} name={product.name} />
        </div>

        <section className="space-y-5">
          <div>
            <div className="flex flex-wrap gap-1.5">
              <span className="chip bg-slate-100 text-slate-700">
                {product.condition === "used" ? "Used" : "Brand new"}
              </span>
              {product.stock === 0 ? (
                <span className="chip bg-red-50 text-red-700">Sold out</span>
              ) : product.stock <= 3 ? (
                <span className="chip bg-gold-100 text-amber-900">Only {product.stock} left</span>
              ) : (
                <span className="chip bg-brand-50 text-brand-700">In stock</span>
              )}
            </div>
            <h1 className="mt-3 text-2xl font-extrabold leading-tight sm:text-[28px]">{product.name}</h1>
            <p className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {formatNaira(product.price)}
            </p>
            {!product.is_active && (
              <p className="mt-3 flex items-center gap-2 rounded-xl bg-gold-100 px-3.5 py-2.5 text-sm font-medium text-amber-900">
                <EyeOff className="h-4 w-4" aria-hidden />
                This product is hidden from buyers.
              </p>
            )}
          </div>

          <div className="hidden gap-3 md:flex">{actions(false)}</div>

          <ul className="card divide-y divide-slate-100 text-sm">
            {[
              [Banknote, "Pay on delivery or by transfer", "You pay the seller directly."],
              [Truck, "Delivery agreed with the seller", place ? `Ships from ${place}.` : "Ask the seller in chat."],
              [ShieldCheck, "Keep it in the app", "Chat and order here so there is a record."],
            ].map(([Icon, title, text]) => (
              <li key={title as string} className="flex items-center gap-3 px-4 py-3">
                <Icon className="h-5 w-5 shrink-0 text-brand-600" aria-hidden />
                <span>
                  <span className="block font-semibold text-slate-900">{title as string}</span>
                  <span className="block text-[13px] text-slate-500">{text as string}</span>
                </span>
              </li>
            ))}
          </ul>

          <Link href={`/s/${store.slug}`} className="card card-hover flex items-center gap-3 p-4">
            <Avatar name={store.name} src={store.logo_url} square className="h-12 w-12 text-lg" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-medium text-slate-500">Sold by</span>
              <span className="flex items-center gap-1.5 font-bold">
                <span className="truncate">{store.name}</span>
                {store.is_verified && <VerifiedBadge label={false} />}
              </span>
              <span className="flex items-center gap-3 text-xs text-slate-500">
                <Rating value={store.rating_avg} count={store.rating_count} />
                {place}
              </span>
            </span>
            <span className="link shrink-0 text-sm">Visit store</span>
          </Link>

          {product.description && (
            <div>
              <h2 className="text-base font-bold">About this product</h2>
              <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-slate-700">
                {product.description}
              </p>
            </div>
          )}

          <div className="flex items-center gap-5 text-xs font-medium text-slate-400">
            <ShareButton
              url={`${SITE_URL}${here}`}
              title={product.name}
              className="inline-flex items-center gap-1.5 hover:text-slate-700"
            />
            {!isOwner && (
              <Link
                href={`/report?product=${product.id}&next=${encodeURIComponent(here)}`}
                className="inline-flex items-center gap-1.5 hover:text-slate-700"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden />
                Report this product
              </Link>
            )}
          </div>
        </section>
      </div>

      {/* loads after the main content, so it never delays it */}
      <Suspense>
        <MoreFromStore storeId={store.id} storeName={store.name} storeSlug={store.slug} productId={product.id} />
      </Suspense>

      {/* pinned buy bar on phones */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-bar backdrop-blur md:hidden">
        <div className="flex items-center gap-2">
          {actions(true)}
        </div>
      </div>
    </div>
  );
}

async function MoreFromStore({
  storeId,
  storeName,
  storeSlug,
  productId,
}: {
  storeId: string;
  storeName: string;
  storeSlug: string;
  productId: string;
}) {
  const supabase = await createClient();
  const { data: more } = await supabase
    .from("products")
    .select("id, name, price, condition, stock, images")
    .eq("store_id", storeId)
    .eq("is_active", true)
    .neq("id", productId)
    .order("created_at", { ascending: false })
    .limit(5);
  if (!more || more.length === 0) return null;
  return (
    <section>
      <SectionHeader title={`More from ${storeName}`} href={`/s/${storeSlug}`} linkLabel="Visit store" />
      <ul className="rail lg:grid lg:grid-cols-5 lg:gap-4 lg:overflow-visible">
        {(more as ProductSummary[]).map((item) => (
          <li key={item.id} className="w-[44%] shrink-0 snap-start sm:w-[30%] lg:w-auto">
            <ProductCard product={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
