import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Store } from "lucide-react";
import { ProductCard, type ProductSummary } from "@/components/ProductCard";
import { StoreCard, type StoreSummary } from "@/components/StoreCard";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { EmptyState, SectionHeader } from "@/components/ui/bits";
import { getCategories, getSectionFeed } from "@/lib/public-data";

async function getCategory(slug: string) {
  return (await getCategories()).find((category) => category.slug === slug) ?? null;
}

export async function generateMetadata({
  params,
}: PageProps<"/market/[slug]">): Promise<Metadata> {
  const category = await getCategory((await params).slug);
  return { title: category?.name ?? "Market section" };
}

export default async function CategoryPage({ params }: PageProps<"/market/[slug]">) {
  const category = await getCategory((await params).slug);
  if (!category) notFound();

  // Public data, shared by all visitors and refreshed about once a minute.
  const feed = await getSectionFeed(category.id, category.slug);
  const stores = feed.stores as StoreSummary[];
  const products = feed.products as ProductSummary[];

  return (
    <div className="space-y-8">
      <div>
        <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-900">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          All sections
        </Link>
        <div className="mt-3 flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lift">
            <CategoryIcon slug={category.slug} emoji={category.icon} className="h-8 w-8" />
          </span>
          <div>
            <h1 className="page-title">{category.name}</h1>
            <p className="mt-0.5 text-sm text-slate-500">{category.description}</p>
          </div>
        </div>
      </div>

      {products.length > 0 && (
        <section>
          <SectionHeader title="Latest products" href={`/search?category=${category.slug}`} />
          <ul className="rail lg:grid lg:grid-cols-5 lg:gap-4 lg:overflow-visible">
            {products.map((product) => (
              <li key={product.id} className="w-[44%] shrink-0 snap-start sm:w-[30%] lg:w-auto">
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <SectionHeader title={`Stores${stores?.length ? ` (${stores.length})` : ""}`} />
        {stores && stores.length > 0 ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store) => (
              <li key={store.id} className="min-w-0">
                <StoreCard store={store} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<Store className="h-7 w-7" aria-hidden />} title="No stores here yet">
            <p>Be the first seller in {category.name}.</p>
            <Link href="/sell" className="btn mt-4">
              Open your store
            </Link>
          </EmptyState>
        )}
      </section>
    </div>
  );
}
