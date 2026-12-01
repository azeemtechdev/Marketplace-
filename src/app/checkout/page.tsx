import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Notice } from "@/components/Notice";
import { formatNaira, NIGERIAN_STATES, one, UUID } from "@/lib/config";
import { PAYMENT_METHODS } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { placeOrder } from "../orders/actions";

export const metadata: Metadata = { title: "Place order" };

// /checkout?product=<id>&qty=<number>
export default async function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  const params = (await searchParams) as Record<string, string>;
  const productId = params.product;
  if (!productId || !UUID.test(productId)) notFound();
  const here = `/checkout?product=${productId}`;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/login?next=${encodeURIComponent(here)}`);

  const [{ data: product }, { data: saved }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, price, stock, images, is_active, stores(owner_id, name, slug, state, city)")
      .eq("id", productId)
      .maybeSingle(),
    supabase
      .from("profile_private")
      .select("phone, state, city, address")
      .eq("id", auth.user.id)
      .maybeSingle(),
  ]);
  const store = one(product?.stores);
  if (!product || !store) notFound();
  if (store.owner_id === auth.user.id) redirect(`/p/${product.id}`);

  const available = product.is_active && product.stock > 0;
  const quantity = Math.min(Math.max(Math.trunc(Number(params.qty)) || 1, 1), product.stock || 1);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href={`/p/${product.id}`} className="text-sm text-brand hover:underline">
        ← Back to product
      </Link>
      <h1 className="text-2xl font-bold">Place your order</h1>

      <section className="card flex items-center gap-3 p-4">
        <span className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">
          {product.images?.[0] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.images[0]} alt="" className="h-full w-full object-cover" />
          )}
        </span>
        <div className="min-w-0">
          <p className="line-clamp-2 font-medium">{product.name}</p>
          <p className="font-bold text-brand">{formatNaira(product.price)} each</p>
          <p className="text-xs text-slate-500">
            Sold by {store.name}
            {(store.city || store.state) && ` · ${[store.city, store.state].filter(Boolean).join(", ")}`}
          </p>
        </div>
      </section>

      {!available ? (
        <p className="card p-6 text-center text-slate-600">
          Sorry, this product is out of stock right now.
        </p>
      ) : (
        <form action={placeOrder} className="card space-y-3 p-5">
          <Notice error={params.error} />
          <input type="hidden" name="product_id" value={product.id} />
          <label className="label">
            How many?
            <input
              className="input"
              type="number"
              name="quantity"
              min={1}
              max={product.stock}
              step={1}
              defaultValue={quantity}
              required
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              {product.stock} in stock
            </span>
          </label>
          <label className="label">
            Delivery address
            <input
              className="input"
              name="address"
              autoComplete="street-address"
              defaultValue={saved?.address ?? ""}
              maxLength={200}
              required
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="label">
              State
              <select className="input" name="state" defaultValue={saved?.state ?? ""} required>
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
              <input
                className="input"
                name="city"
                defaultValue={saved?.city ?? ""}
                maxLength={60}
                required
              />
            </label>
          </div>
          <label className="label">
            Phone number for delivery
            <input
              className="input"
              type="tel"
              name="phone"
              autoComplete="tel"
              defaultValue={saved?.phone ?? ""}
              required
            />
          </label>
          <fieldset>
            <legend className="label">How will you pay?</legend>
            <div className="mt-1 space-y-2">
              {Object.entries(PAYMENT_METHODS).map(([value, label], index) => (
                <label
                  key={value}
                  className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <input
                    type="radio"
                    name="payment_method"
                    value={value}
                    defaultChecked={index === 0}
                    className="accent-teal-700"
                  />
                  {label}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              You pay the seller directly. Agree the delivery fee and payment
              details with the seller in chat.
            </p>
          </fieldset>
          <label className="label">
            Note to seller (optional)
            <textarea
              className="input"
              name="note"
              rows={2}
              maxLength={1000}
              placeholder="Colour, size, best time to deliver..."
            />
          </label>
          <button className="btn w-full">Place order</button>
          <p className="text-center text-xs text-slate-500">
            The seller will confirm your order. You can cancel before they do.
          </p>
        </form>
      )}
    </div>
  );
}
