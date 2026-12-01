import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Banknote, ChevronLeft, ImageOff, Landmark, Lock, PackageX } from "lucide-react";
import { Notice } from "@/components/Notice";
import { OrderSummary } from "@/components/OrderSummary";
import { EmptyState } from "@/components/ui/bits";
import { formatNaira, NIGERIAN_STATES, one, thumbUrl, UUID } from "@/lib/config";
import { createClient, getUser } from "@/lib/supabase/server";
import { placeOrder } from "../orders/actions";

export const metadata: Metadata = { title: "Place order" };

const PAYMENTS = [
  ["pay_on_delivery", Banknote, "Pay on delivery", "Pay when the item gets to you."],
  ["bank_transfer", Landmark, "Bank transfer", "The seller sends account details in chat."],
] as const;

// /checkout?product=<id>&qty=<number>
export default async function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  const params = (await searchParams) as Record<string, string>;
  const productId = params.product;
  if (!productId || !UUID.test(productId)) notFound();
  const here = `/checkout?product=${productId}`;

  const supabase = await createClient();
  const auth = { user: await getUser() };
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

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <Link
          href={`/p/${product.id}`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-900"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Back to product
        </Link>
        <h1 className="page-title mt-2">Place your order</h1>
      </div>

      {!available ? (
        <EmptyState icon={<PackageX className="h-7 w-7" aria-hidden />} title="Out of stock">
          <p>Sorry, {product.name} is not available right now.</p>
          <Link href={`/s/${store.slug}`} className="btn mt-4">
            See more from {store.name}
          </Link>
        </EmptyState>
      ) : (
        <form action={placeOrder} className="grid items-start gap-5 md:grid-cols-[1fr_340px]">
          <input type="hidden" name="product_id" value={product.id} />
          <div className="space-y-5">
            <Notice error={params.error} />

            <fieldset className="card space-y-4 p-5">
              <legend className="sr-only">Delivery details</legend>
              <h2 className="font-bold">Where should it go?</h2>
              <label className="label">
                Delivery address
                <input
                  className="input"
                  name="address"
                  autoComplete="street-address"
                  defaultValue={saved?.address ?? ""}
                  placeholder="House number and street"
                  maxLength={200}
                  required
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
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
                Phone number
                <input
                  className="input"
                  type="tel"
                  name="phone"
                  autoComplete="tel"
                  defaultValue={saved?.phone ?? ""}
                  placeholder="0801 234 5678"
                  required
                />
                <span className="hint">The seller or rider will call this number.</span>
              </label>
            </fieldset>

            <fieldset className="card space-y-3 p-5">
              <legend className="sr-only">Payment</legend>
              <h2 className="font-bold">How will you pay?</h2>
              {PAYMENTS.map(([value, Icon, label, note], index) => (
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 p-3.5 transition has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:ring-1 has-checked:ring-brand-600"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700 ring-1 ring-slate-200">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="flex-1">
                    <span className="block text-sm font-bold">{label}</span>
                    <span className="block text-[13px] text-slate-500">{note}</span>
                  </span>
                  <input
                    type="radio"
                    name="payment_method"
                    value={value}
                    defaultChecked={index === 0}
                    className="h-5 w-5 accent-[var(--color-brand-600)]"
                  />
                </label>
              ))}
            </fieldset>

            <label className="card block p-5">
              <span className="font-bold">Note to seller</span>
              <span className="ml-1 text-sm text-slate-400">(optional)</span>
              <textarea
                className="input"
                name="note"
                rows={2}
                maxLength={1000}
                placeholder="Colour, size, best time to deliver..."
              />
            </label>
          </div>

          <aside className="card space-y-4 p-5 md:sticky md:top-24">
            <div className="flex items-center gap-3">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-300">
                {product.images?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumbUrl(product.images[0])} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ImageOff className="h-6 w-6" strokeWidth={1.5} aria-hidden />
                )}
              </span>
              <div className="min-w-0">
                <p className="line-clamp-2 text-sm font-semibold leading-snug">{product.name}</p>
                <p className="text-xs text-slate-500">Sold by {store.name}</p>
                <p className="text-sm font-bold">{formatNaira(product.price)}</p>
              </div>
            </div>
            <OrderSummary
              price={Number(product.price)}
              max={product.stock}
              initial={Math.trunc(Number(params.qty)) || 1}
            />
            <button className="btn btn-lg w-full">Place order</button>
            <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              No payment is taken now. The item is set aside for you when the
              seller confirms, and you can cancel before they do.
            </p>
          </aside>
        </form>
      )}
    </div>
  );
}
