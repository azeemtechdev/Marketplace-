import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/Notice";
import { formatNaira, NIGERIAN_STATES, SITE_URL, storeLink } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { openStore } from "../actions";

export const metadata: Metadata = { title: "My store" };

export default async function SellPage({ searchParams }: PageProps<"/sell">) {
  const { error, opened, saved } = (await searchParams) as Record<string, string>;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/sell");

  const { data: store } = await supabase
    .from("stores")
    .select("id, name, slug, is_verified, status")
    .eq("owner_id", auth.user.id)
    .maybeSingle();

  if (store) {
    const [{ data: referrals }, { data: products }] = await Promise.all([
      supabase.rpc("my_referral_count"),
      supabase
        .from("products")
        .select("id, name, price, stock, images, is_active")
        .eq("store_id", store.id)
        .order("created_at", { ascending: false }),
    ]);
    const savedMessage = {
      added: "Product added.",
      updated: "Product saved.",
      deleted: "Product deleted.",
    }[saved as string];
    const link = storeLink(store.slug);
    const shareText = encodeURIComponent(`Visit my store, ${store.name}: ${link}`);
    return (
      <div className="mx-auto max-w-xl space-y-4">
        {opened && <Notice message="Your store is open. Share your link to bring in customers." />}
        {savedMessage && <Notice message={savedMessage} />}
        {store.status === "suspended" && (
          <Notice error="Your store is suspended and hidden from buyers. Contact support." />
        )}
        <section className="card space-y-3 p-5">
          <h1 className="text-xl font-bold">{store.name}</h1>
          <div>
            <p className="label">Your store link</p>
            <p className="mt-1 break-all rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm">
              {link}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              className="btn"
              href={`https://wa.me/?text=${shareText}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Share on WhatsApp
            </a>
            <Link className="btn-outline" href={`/s/${store.slug}`}>
              View my store
            </Link>
            <Link className="btn-outline" href="/orders?view=sales">
              Store orders
            </Link>
          </div>
          <p className="text-sm text-slate-600">
            People who registered through your link:{" "}
            <strong>{referrals ?? 0}</strong>
          </p>
        </section>
        <section className="card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              My products{products?.length ? ` (${products.length})` : ""}
            </h2>
            {store.status === "active" && (
              <Link href="/sell/products/new" className="btn !py-2">
                Add product
              </Link>
            )}
          </div>
          {products && products.length > 0 ? (
            <ul className="mt-3 divide-y divide-slate-100">
              {products.map((product) => (
                <li key={product.id}>
                  <Link
                    href={`/sell/products/${product.id}`}
                    className="flex items-center gap-3 py-3 hover:bg-slate-50"
                  >
                    <span className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      {product.images?.[0] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={product.images[0]}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{product.name}</span>
                      <span className="block text-sm font-bold text-brand">
                        {formatNaira(product.price)}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
                        {!product.is_active && " · Hidden"}
                      </span>
                    </span>
                    <span className="text-sm font-medium text-brand">Edit</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-600">
              You have not added any products yet. Add your first one so buyers
              have something to see when they open your link.
            </p>
          )}
        </section>
      </div>
    );
  }

  const { data: categories } = await supabase
    .from("categories")
    .select("id, name")
    .order("sort_order");

  return (
    <div className="card mx-auto max-w-xl space-y-4 p-6">
      <div>
        <h1 className="text-xl font-bold">Open your store</h1>
        <p className="text-sm text-slate-600">
          Choose your section of the market and get a link you can share anywhere.
        </p>
      </div>
      <Notice error={error} />
      <form action={openStore} className="space-y-3">
        <label className="label">
          Store name
          <input className="input" name="name" required minLength={2} maxLength={60} />
        </label>
        <label className="label">
          Store link
          <span className="mt-1 flex items-center gap-1">
            <span className="shrink-0 text-xs font-normal text-slate-500">
              {SITE_URL.replace(/^https?:\/\//, "")}/s/
            </span>
            <input
              className="input !mt-0"
              name="slug"
              placeholder="ade-gadgets"
              pattern="[A-Za-z0-9 \-]{3,40}"
              title="3 to 40 letters, numbers or dashes"
              maxLength={40}
            />
          </span>
          <span className="mt-1 block text-xs font-normal text-slate-500">
            Leave empty to use your store name. It cannot be changed later.
          </span>
        </label>
        <label className="label">
          Market section
          <select className="input" name="category_id" required defaultValue="">
            <option value="" disabled>
              Choose a section
            </option>
            {categories?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          What do you sell?
          <textarea className="input" name="description" rows={3} maxLength={1000} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="label">
            State
            <select className="input" name="state" required defaultValue="">
              <option value="" disabled>
                Choose a state
              </option>
              {NIGERIAN_STATES.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </label>
          <label className="label">
            City or area
            <input className="input" name="city" maxLength={60} />
          </label>
        </div>
        <label className="label">
          Shop address (optional)
          <input className="input" name="address" maxLength={200} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="label">
            Phone (optional)
            <input className="input" type="tel" name="phone" maxLength={20} />
          </label>
          <label className="label">
            WhatsApp number (optional)
            <input className="input" type="tel" name="whatsapp" maxLength={20} />
          </label>
        </div>
        <button className="btn w-full">Open my store</button>
      </form>
    </div>
  );
}
