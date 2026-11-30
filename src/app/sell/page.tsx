import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/Notice";
import { NIGERIAN_STATES, SITE_URL, storeLink } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { openStore } from "../actions";

export const metadata: Metadata = { title: "My store" };

export default async function SellPage({ searchParams }: PageProps<"/sell">) {
  const { error, opened } = (await searchParams) as Record<string, string>;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/sell");

  const { data: store } = await supabase
    .from("stores")
    .select("name, slug, is_verified, status")
    .eq("owner_id", auth.user.id)
    .maybeSingle();

  if (store) {
    const { data: referrals } = await supabase.rpc("my_referral_count");
    const link = storeLink(store.slug);
    const shareText = encodeURIComponent(`Visit my store, ${store.name}: ${link}`);
    return (
      <div className="mx-auto max-w-xl space-y-4">
        {opened && <Notice message="Your store is open. Share your link to bring in customers." />}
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
          </div>
          <p className="text-sm text-slate-600">
            People who registered through your link:{" "}
            <strong>{referrals ?? 0}</strong>
          </p>
        </section>
        <p className="card p-5 text-sm text-slate-600">
          Adding products, chat and orders are coming in the next updates.
        </p>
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
