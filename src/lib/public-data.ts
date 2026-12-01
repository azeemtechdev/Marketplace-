import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";

// Public information that is the same for every visitor and changes
// slowly. It is read from the database once and then reused for a short
// time, so busy pages (home, market sections) usually need no database
// request at all. Nothing here depends on who is signed in.

/** Database client with no user session: it can only see public data. */
const publicClient = () =>
  createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

const STORE_FIELDS =
  "id, name, slug, description, logo_url, state, city, is_verified, rating_avg, rating_count";

/** The sections of the market. Refreshed every 5 minutes, and at once when an admin edits them. */
export const getCategories = unstable_cache(
  async () => {
    const { data, error } = await publicClient()
      .from("categories")
      .select("id, name, slug, description, icon")
      .order("sort_order");
    if (error) throw new Error(error.message); // errors are not kept
    return data;
  },
  ["categories"],
  { revalidate: 300, tags: ["categories"] },
);

/** Home page: newest products and stores to visit. Refreshed every minute. */
export const getHomeFeed = unstable_cache(
  async () => {
    const supabase = publicClient();
    const [products, stores] = await Promise.all([
      supabase.rpc("search_products", { p_sort: "newest", p_limit: 10 }),
      supabase
        .from("stores")
        .select(STORE_FIELDS)
        .order("is_verified", { ascending: false })
        .order("rating_count", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(6),
    ]);
    if (products.error || stores.error) throw new Error("home feed unavailable");
    return { products: products.data ?? [], stores: stores.data ?? [] };
  },
  ["home-feed"],
  { revalidate: 60, tags: ["market"] },
);

/** One market section: its stores and newest products. Refreshed every minute. */
export const getSectionFeed = unstable_cache(
  async (categoryId: string, slug: string) => {
    const supabase = publicClient();
    const [stores, products] = await Promise.all([
      supabase
        .from("stores")
        .select(STORE_FIELDS)
        .eq("category_id", categoryId)
        .order("is_verified", { ascending: false })
        .order("rating_avg", { ascending: false })
        .limit(60),
      supabase.rpc("search_products", { p_category: slug, p_sort: "newest", p_limit: 10 }),
    ]);
    if (stores.error || products.error) throw new Error("section feed unavailable");
    return { stores: stores.data ?? [], products: products.data ?? [] };
  },
  ["section-feed"],
  { revalidate: 60, tags: ["market"] },
);
