import type { Metadata } from "next";
import { cache, Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Flag, MapPin, Package, Settings, Star } from "lucide-react";
import { ChatButton } from "@/components/ChatButton";
import { ProductGrid, type ProductSummary } from "@/components/ProductCard";
import { ShareButton } from "@/components/ShareButton";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState, Rating, Stars, VerifiedBadge } from "@/components/ui/bits";
import { APP_NAME, one, storeLink } from "@/lib/config";
import { createClient, getUser } from "@/lib/supabase/server";

// The public page behind every store's shareable link: /s/<slug>

// cache(): the page and its title share one database request
const getStore = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("stores")
    .select(
      "id, owner_id, name, slug, description, logo_url, banner_url, state, city, is_verified, rating_avg, rating_count, categories(name, slug)",
    )
    .eq("slug", slug.toLowerCase())
    .maybeSingle();
  return data;
});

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

const reviewDate = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  month: "short",
  year: "numeric",
});

const PAGE_SIZE = 24;

export default async function StorePage({ params, searchParams }: PageProps<"/s/[slug]">) {
  const slug = (await params).slug.toLowerCase();
  const page = Math.min(Math.max(Math.trunc(Number((await searchParams).page)) || 1, 1), 500);

  // The store, its products and the signed-in user are all asked for at
  // the same time. Products are found by the store's link name, so they
  // do not have to wait for the store to load first.
  const supabase = await createClient();
  // Reviews are requested now but not waited for: they appear when ready.
  const reviewsRequest = supabase
    .from("reviews")
    .select(
      "id, rating, comment, created_at, buyer:profiles!reviews_buyer_id_fkey(full_name), stores!inner(slug)",
    )
    .eq("stores.slug", slug)
    .order("created_at", { ascending: false })
    .limit(20)
    .then(({ data }) => (data ?? []) as StoreReview[]);

  const [store, { data: products, count }, user] = await Promise.all([
    getStore(slug),
    supabase
      .from("products")
      .select("id, name, price, condition, stock, images, stores!inner(slug)", { count: "exact" })
      .eq("stores.slug", slug)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .order("id")
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    getUser(),
  ]);
  if (!store) notFound();

  const category = one(store.categories);
  const isOwner = user?.id === store.owner_id;
  const here = `/s/${store.slug}`;
  const registerHref = `/register?ref=${store.slug}&next=${encodeURIComponent(here)}`;
  const place = [store.city, store.state].filter(Boolean).join(", ") || "Nigeria";
  const productCount = count ?? products?.length ?? 0;
  const lastPage = Math.max(Math.ceil(productCount / PAGE_SIZE), 1);

  return (
    <div className="space-y-8">
      {/* ---------- store front ---------- */}
      <section className="card overflow-hidden">
        <div className="relative h-28 overflow-hidden bg-brand-900 sm:h-40">
          {store.banner_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={store.banner_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <>
              <div className="pattern-dots absolute inset-0" aria-hidden />
              <div aria-hidden className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-brand-500/40 blur-3xl" />
              <div aria-hidden className="absolute -bottom-24 left-1/4 h-48 w-48 rounded-full bg-gold-400/25 blur-3xl" />
            </>
          )}
        </div>
        <div className="relative px-5 pb-5 sm:px-8 sm:pb-7">
          <div className="-mt-10 flex items-end justify-between gap-3 sm:-mt-12">
            <Avatar
              name={store.name}
              src={store.logo_url}
              square
              className="h-20 w-20 text-3xl ring-4 ring-white sm:h-24 sm:w-24"
            />
            <div className="hidden gap-2 sm:flex">
              <StoreActions />
            </div>
          </div>

          <h1 className="mt-3 flex flex-wrap items-center gap-2 text-2xl font-extrabold sm:text-3xl">
            {store.name}
            {store.is_verified && <VerifiedBadge />}
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
            {category && (
              <Link href={`/market/${category.slug}`} className="link">
                {category.name}
              </Link>
            )}
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" aria-hidden />
              {place}
            </span>
            <Rating value={store.rating_avg} count={store.rating_count} />
            <span className="flex items-center gap-1">
              <Package className="h-3.5 w-3.5" aria-hidden />
              {productCount} {productCount === 1 ? "product" : "products"}
            </span>
          </p>
          {store.description && (
            <p className="mt-3 max-w-2xl whitespace-pre-line text-[15px] leading-relaxed text-slate-700">
              {store.description}
            </p>
          )}
          <div className="mt-5 flex gap-2 sm:hidden [&>*]:flex-1 [&_button]:w-full [&_a]:w-full">
            <StoreActions />
          </div>
        </div>
      </section>

      {/* ---------- products ---------- */}
      <section>
        <h2 className="section-title mb-3">Products</h2>
        {products && products.length > 0 ? (
          <>
            <ProductGrid products={products as ProductSummary[]} />
            {lastPage > 1 && (
              <nav aria-label="Product pages" className="mt-5 flex items-center justify-between">
                {page > 1 ? (
                  <Link href={page > 2 ? `${here}?page=${page - 1}` : here} className="btn-outline">
                    Previous
                  </Link>
                ) : (
                  <span />
                )}
                <span className="text-sm font-medium text-slate-500">
                  Page {page} of {lastPage}
                </span>
                {page < lastPage ? (
                  <Link href={`${here}?page=${page + 1}`} className="btn-outline">
                    Next
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            )}
          </>
        ) : page > 1 ? (
          <EmptyState icon={<Package className="h-7 w-7" aria-hidden />} title="No more products">
            <Link href={here} className="btn mt-4">
              Back to the first page
            </Link>
          </EmptyState>
        ) : (
          <EmptyState icon={<Package className="h-7 w-7" aria-hidden />} title="Nothing on the shelves yet">
            <p>
              {isOwner
                ? "Add your first product so buyers have something to see."
                : "This store has not listed any products yet. Chat with the seller to ask what they have."}
            </p>
            {isOwner && (
              <Link href="/sell/products/new" className="btn mt-4">
                Add a product
              </Link>
            )}
          </EmptyState>
        )}
      </section>

      {/* ---------- reviews: load after the products ---------- */}
      <section>
        <h2 className="section-title mb-3">Reviews</h2>
        <Suspense fallback={<div className="skeleton h-28 w-full !rounded-2xl" />}>
          <StoreReviews request={reviewsRequest} ratingAvg={Number(store.rating_avg)} ratingCount={store.rating_count} />
        </Suspense>
      </section>

      {!isOwner && (
        <p className="text-center">
          <Link
            href={`/report?store=${store.id}&next=${encodeURIComponent(here)}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-700"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden />
            Report this store
          </Link>
        </p>
      )}
    </div>
  );

  function StoreActions() {
    return (
      <>
        {isOwner ? (
          <Link href="/sell" className="btn">
            <Settings className="h-[18px] w-[18px]" aria-hidden />
            Manage store
          </Link>
        ) : user ? (
          <ChatButton storeId={store!.id} back={here} />
        ) : (
          <Link href={registerHref} className="btn">
            Sign up to chat and buy
          </Link>
        )}
        <ShareButton url={storeLink(store!.slug)} title={`${store!.name} on ${APP_NAME}`} />
      </>
    );
  }
}

type StoreReview = {
  id: string;
  rating: number;
  comment: string;
  created_at: string;
  buyer: { full_name: string } | { full_name: string }[] | null;
};

async function StoreReviews({
  request,
  ratingAvg,
  ratingCount,
}: {
  request: PromiseLike<StoreReview[]>;
  ratingAvg: number;
  ratingCount: number;
}) {
  const reviews = await request;
  return (
    <>
    {reviews && reviews.length > 0 ? (
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <div className="card flex items-center gap-4 p-5 lg:flex-col lg:justify-center lg:text-center">
          <p className="text-5xl font-extrabold tracking-tight">
            {Number(ratingAvg).toFixed(1)}
          </p>
          <div>
            <Stars value={Math.round(Number(ratingAvg))} size="h-5 w-5" />
            <p className="mt-1 text-sm text-slate-500">
              {ratingCount} {ratingCount === 1 ? "review" : "reviews"} from buyers
            </p>
          </div>
        </div>
        <ul className="card divide-y divide-slate-100">
          {reviews.map((review) => {
            const buyer = one(review.buyer)?.full_name?.split(" ")[0] || "Buyer";
            return (
              <li key={review.id} className="flex gap-3 p-4 sm:p-5">
                <Avatar name={buyer} className="h-10 w-10 text-sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{buyer}</span>
                    <span className="text-xs text-slate-400">
                      {reviewDate.format(new Date(review.created_at))}
                    </span>
                  </p>
                  <Stars value={review.rating} size="h-3.5 w-3.5" />
                  {review.comment && (
                    <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                      {review.comment}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    ) : (
      <EmptyState icon={<Star className="h-7 w-7" aria-hidden />} title="No reviews yet">
        <p>Buyers can rate this store after an order is delivered.</p>
      </EmptyState>
    )}
    </>
  );
}
