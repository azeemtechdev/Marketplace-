import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SearchBox } from "@/components/SearchBox";
import { StoreCard, type StoreSummary } from "@/components/StoreCard";
import { createClient } from "@/lib/supabase/server";

async function getCategory(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("categories")
    .select("id, name, slug, description, icon")
    .eq("slug", slug)
    .maybeSingle();
  return data;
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

  const supabase = await createClient();
  const { data: stores } = await supabase
    .from("stores")
    .select("id, name, slug, description, state, city, is_verified, rating_avg, rating_count")
    .eq("category_id", category.id)
    .order("is_verified", { ascending: false })
    .order("rating_avg", { ascending: false })
    .limit(60);

  return (
    <div className="space-y-4">
      <Link href="/" className="text-sm text-brand hover:underline">
        ← All sections
      </Link>
      <div>
        <h1 className="text-2xl font-bold">
          <span aria-hidden>{category.icon}</span> {category.name}
        </h1>
        <p className="text-sm text-slate-600">{category.description}</p>
      </div>

      <SearchBox category={category.slug} />
      <Link
        href={`/search?category=${category.slug}`}
        className="inline-block text-sm font-medium text-brand hover:underline"
      >
        See all products in this section →
      </Link>

      <h2 className="text-lg font-semibold">Stores</h2>

      {stores && stores.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          {(stores as StoreSummary[]).map((store) => (
            <li key={store.id}>
              <StoreCard store={store} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="card p-6 text-center">
          <p className="text-slate-600">No stores in this section yet.</p>
          <Link href="/sell" className="btn mt-3">
            Be the first to open one
          </Link>
        </div>
      )}
    </div>
  );
}
