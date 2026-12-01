import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ChevronRight, Eye, ImageOff, ImagePlus, Package, Pencil, Plus, ShoppingBag, Star, Users,
} from "lucide-react";
import { Notice } from "@/components/Notice";
import { ShareButton } from "@/components/ShareButton";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState, VerifiedBadge } from "@/components/ui/bits";
import { APP_NAME, formatNaira, thumbUrl, NIGERIAN_STATES, SITE_URL, storeLink } from "@/lib/config";
import { getCategories } from "@/lib/public-data";
import { createClient, getUser } from "@/lib/supabase/server";
import { openStore } from "../actions";

export const metadata: Metadata = { title: "My store" };

export default async function SellPage({ searchParams }: PageProps<"/sell">) {
  const { error, opened, saved } = (await searchParams) as Record<string, string>;
  const supabase = await createClient();
  const auth = { user: await getUser() };
  if (!auth.user) redirect("/login?next=/sell");

  // Asked together: the store, its products (found through the owner, so
  // they need not wait for the store), sign-ups through the link, new orders.
  const [{ data: store }, { data: products }, { data: referrals }, { count: newOrders }] =
    await Promise.all([
      supabase
        .from("stores")
        .select("id, name, slug, logo_url, is_verified, status, rating_avg, rating_count")
        .eq("owner_id", auth.user.id)
        .maybeSingle(),
      supabase
        .from("products")
        .select("id, name, price, stock, images, is_active, stores!inner(owner_id)")
        .eq("stores.owner_id", auth.user.id)
        .order("created_at", { ascending: false }),
      supabase.rpc("my_referral_count"),
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("seller_id", auth.user.id)
        .eq("status", "pending"),
    ]);

  if (store) {
    const savedMessage = {
      added: "Product added.",
      updated: "Product saved.",
      deleted: "Product deleted.",
      store: "Your store has been updated.",
    }[saved as string];
    const link = storeLink(store.slug);
    const shareText = encodeURIComponent(`Visit my store, ${store.name}: ${link}`);

    const stats: [React.ReactNode, string, string | number, string?][] = [
      [<ShoppingBag key="o" className="h-5 w-5" aria-hidden />, "New orders", newOrders ?? 0, "/orders?view=sales"],
      [<Package key="p" className="h-5 w-5" aria-hidden />, "Products", products?.length ?? 0],
      [<Users key="u" className="h-5 w-5" aria-hidden />, "Joined by your link", referrals ?? 0],
      [
        <Star key="s" className="h-5 w-5" aria-hidden />,
        "Rating",
        store.rating_count > 0 ? Number(store.rating_avg).toFixed(1) : "–",
      ],
    ];

    return (
      <div className="mx-auto max-w-3xl space-y-5">
        {opened && <Notice message="Your store is open. Share your link to bring in customers." />}
        {savedMessage && <Notice message={savedMessage} />}
        {store.status === "suspended" && (
          <>
            <Notice error="Your store is suspended and hidden from buyers." />
            <p className="-mt-2 text-sm">
              <Link href="/help" className="link">
                Contact us to sort it out
              </Link>
            </p>
          </>
        )}

        <section className="flex items-center gap-4">
          <Avatar name={store.name} src={store.logo_url} square className="h-16 w-16 text-2xl" />
          <div className="min-w-0 flex-1">
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-extrabold">
              <span className="truncate">{store.name}</span>
              {store.is_verified && <VerifiedBadge />}
            </h1>
            <Link href={`/s/${store.slug}`} className="link inline-flex items-center gap-1 text-sm">
              <Eye className="h-4 w-4" aria-hidden />
              See what buyers see
            </Link>
          </div>
          <Link href="/sell/edit" className="btn-outline shrink-0">
            <Pencil className="h-4 w-4" aria-hidden />
            Edit
          </Link>
        </section>

        {!store.logo_url && (
          <Link
            href="/sell/edit"
            className="flex items-center gap-3 rounded-2xl bg-gold-100 px-4 py-3 text-sm text-amber-900 transition hover:bg-gold-300/60"
          >
            <ImagePlus className="h-5 w-5 shrink-0" aria-hidden />
            <span>
              <strong>Add your logo.</strong> Stores with a logo look more trustworthy to buyers.
            </span>
            <ChevronRight className="ml-auto h-4 w-4 shrink-0" aria-hidden />
          </Link>
        )}

        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map(([icon, label, value, href]) => {
            const body = (
              <>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  {icon}
                </span>
                <span className="mt-3 block text-2xl font-extrabold tracking-tight">{value}</span>
                <span className="text-[13px] text-slate-500">{label}</span>
              </>
            );
            return (
              <li key={label}>
                {href ? (
                  <Link href={href} className="card card-hover block h-full p-4">
                    {body}
                  </Link>
                ) : (
                  <div className="card h-full p-4">{body}</div>
                )}
              </li>
            );
          })}
        </ul>

        <section className="relative overflow-hidden rounded-2xl bg-brand-900 p-5 text-white sm:p-6">
          <div className="pattern-dots absolute inset-0" aria-hidden />
          <div className="relative">
            <h2 className="text-lg font-bold">Your store link</h2>
            <p className="mt-0.5 text-sm text-brand-100">
              Share it anywhere. People who sign up through it are counted for you.
            </p>
            <p className="mt-4 break-all rounded-xl bg-white/10 px-3.5 py-3 font-mono text-sm ring-1 ring-white/15">
              {link}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                className="btn-gold"
                href={`https://wa.me/?text=${shareText}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Share on WhatsApp
              </a>
              <ShareButton
                url={link}
                title={`${store.name} on ${APP_NAME}`}
                label="Copy link"
                copyOnly
                className="btn-ghost text-white ring-1 ring-white/25 hover:bg-white/10"
              />
            </div>
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="section-title">My products</h2>
            {store.status === "active" && (
              <Link href="/sell/products/new" className="btn">
                <Plus className="h-[18px] w-[18px]" aria-hidden />
                Add product
              </Link>
            )}
          </div>
          {products && products.length > 0 ? (
            <ul className="card divide-y divide-slate-100 overflow-hidden">
              {products.map((product) => (
                <li key={product.id}>
                  <Link
                    href={`/sell/products/${product.id}`}
                    className="flex items-center gap-3.5 p-3.5 transition hover:bg-slate-50"
                  >
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-300">
                      {product.images?.[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumbUrl(product.images[0])}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <ImageOff className="h-6 w-6" strokeWidth={1.5} aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{product.name}</span>
                      <span className="block font-extrabold tracking-tight">
                        {formatNaira(product.price)}
                      </span>
                      <span className="mt-0.5 flex flex-wrap gap-1.5">
                        <span
                          className={`chip !py-0.5 ${
                            product.stock > 0 ? "bg-brand-50 text-brand-700" : "bg-red-50 text-red-700"
                          }`}
                        >
                          {product.stock > 0 ? `${product.stock} in stock` : "Sold out"}
                        </span>
                        {!product.is_active && (
                          <span className="chip bg-slate-100 !py-0.5 text-slate-600">Hidden</span>
                        )}
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<Package className="h-7 w-7" aria-hidden />} title="No products yet">
              <p>Add your first one so buyers have something to see when they open your link.</p>
            </EmptyState>
          )}
        </section>
      </div>
    );
  }

  const categories = await getCategories();

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <p className="chip bg-gold-100 text-amber-900">Free · takes two minutes</p>
        <h1 className="page-title mt-3">Open your store</h1>
        <p className="mt-1.5 text-[15px] text-slate-500">
          Pick your section of the market and get a link you can share anywhere.
        </p>
      </div>
      <Notice error={error} />
      <form action={openStore} className="space-y-5">
        <fieldset className="card space-y-4 p-5">
          <legend className="sr-only">About your store</legend>
          <label className="label">
            Store name
            <input
              className="input"
              name="name"
              required
              minLength={2}
              maxLength={60}
              placeholder="Ade Gadgets"
            />
          </label>
          <label className="label">
            Store link
            <span className="mt-1.5 flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-card focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
              <span className="flex shrink-0 items-center pl-3.5 text-sm font-normal text-slate-500">
                {SITE_URL.replace(/^https?:\/\//, "")}/s/
              </span>
              <input
                className="min-h-12 w-full min-w-0 bg-transparent px-1 text-base font-normal outline-none"
                name="slug"
                placeholder="ade-gadgets"
                pattern="[A-Za-z0-9 \-]{3,40}"
                title="3 to 40 letters, numbers or dashes"
                maxLength={40}
              />
            </span>
            <span className="hint">Leave empty to use your store name. It cannot be changed later.</span>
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
            <textarea
              className="input"
              name="description"
              rows={3}
              maxLength={1000}
              placeholder="A sentence or two that tells buyers what to expect."
            />
          </label>
        </fieldset>

        <fieldset className="card space-y-4 p-5">
          <legend className="sr-only">Where you are</legend>
          <div className="grid gap-4 sm:grid-cols-2">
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
            Shop address <span className="font-normal text-slate-400">(optional)</span>
            <input className="input" name="address" maxLength={200} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="label">
              Phone <span className="font-normal text-slate-400">(optional)</span>
              <input className="input" type="tel" name="phone" maxLength={20} />
            </label>
            <label className="label">
              WhatsApp <span className="font-normal text-slate-400">(optional)</span>
              <input className="input" type="tel" name="whatsapp" maxLength={20} />
            </label>
          </div>
        </fieldset>
        <button className="btn btn-lg w-full">Open my store</button>
      </form>
    </div>
  );
}
