import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { requireAdmin } from "@/lib/admin";
import { one } from "@/lib/config";
import { updateStore } from "../actions";

const FILTERS = [
  ["", "All"],
  ["unverified", "Not verified"],
  ["verified", "Verified"],
  ["suspended", "Suspended"],
];

export default async function AdminStores({ searchParams }: PageProps<"/admin/stores">) {
  const params = (await searchParams) as Record<string, string>;
  const q = (params.q ?? "").trim().slice(0, 60);
  const show = FILTERS.some(([value]) => value === params.show) ? params.show : "";
  const { supabase } = await requireAdmin("/admin/stores");

  let query = supabase
    .from("stores")
    .select(
      "id, owner_id, name, slug, state, city, is_verified, status, rating_avg, rating_count, created_at, categories(name), owner:profiles!stores_owner_id_fkey(full_name)",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (q) query = query.ilike("name", `%${q.replace(/[%_\\]/g, "\\$&")}%`);
  if (show === "unverified") query = query.eq("is_verified", false);
  if (show === "verified") query = query.eq("is_verified", true);
  if (show === "suspended") query = query.eq("status", "suspended");
  const { data: stores } = await query;

  // Phone numbers, to call a seller before verifying them. Store contact
  // details are not public; this function only answers admins and owners.
  const [{ data: storeContacts }, { data: ownerContacts }] = stores?.length
    ? await Promise.all([
        supabase.rpc("store_contacts", { p_store_ids: stores.map((store) => store.id) }),
        supabase.from("profile_private").select("id, phone").in("id", stores.map((store) => store.owner_id)),
      ])
    : [{ data: [] }, { data: [] }];
  const storePhones = new Map(
    ((storeContacts ?? []) as { store_id: string; phone: string | null }[]).map((row) => [row.store_id, row.phone]),
  );
  const phones = new Map((ownerContacts ?? []).map((row) => [row.id, row.phone]));

  const here = `/admin/stores?${new URLSearchParams({ ...(q && { q }), ...(show && { show }) })}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Stores</h1>
      <Notice error={params.error} message={params.message} />

      <form className="flex gap-2" role="search">
        {show && <input type="hidden" name="show" value={show} />}
        <input
          className="input !mt-0"
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search by store name"
          aria-label="Search by store name"
        />
        <button className="btn shrink-0">Search</button>
      </form>
      <div className="flex flex-wrap gap-2 text-sm">
        {FILTERS.map(([value, label]) => (
          <Link
            key={label}
            href={`/admin/stores?${new URLSearchParams({ ...(q && { q }), ...(value && { show: value }) })}`}
            className={`rounded-full px-3 py-1 font-medium ${
              show === value ? "bg-brand text-white" : "bg-white text-slate-700 ring-1 ring-slate-300"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {stores && stores.length > 0 ? (
        <ul className="space-y-3">
          {stores.map((store) => {
            const phone = storePhones.get(store.id) || phones.get(store.owner_id);
            const suspended = store.status === "suspended";
            return (
              <li key={store.id} className="card space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/s/${store.slug}`} className="link">
                    {store.name}
                  </Link>
                  {store.is_verified && (
                    <span className="chip bg-brand-50 text-brand-700">
                      Verified
                    </span>
                  )}
                  {suspended && (
                    <span className="chip bg-red-50 text-red-700">
                      Suspended
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600">
                  {one(store.categories)?.name} ·{" "}
                  {[store.city, store.state].filter(Boolean).join(", ") || "No location"}
                  {store.rating_count > 0 &&
                    ` · ★ ${Number(store.rating_avg).toFixed(1)} (${store.rating_count})`}
                </p>
                <p className="text-sm text-slate-600">
                  Owner: {one(store.owner)?.full_name || "No name"}
                  {phone && (
                    <>
                      {" · "}
                      <a href={`tel:${phone}`} className="link">
                        {phone}
                      </a>
                    </>
                  )}
                </p>
                <form action={updateStore} className="flex flex-wrap gap-2">
                  <input type="hidden" name="store_id" value={store.id} />
                  <input type="hidden" name="back" value={here} />
                  <button
                    name="change"
                    value={store.is_verified ? "unverify" : "verify"}
                    className={store.is_verified ? "btn-outline !py-2" : "btn !py-2"}
                  >
                    {store.is_verified ? "Remove verified badge" : "Verify"}
                  </button>
                  <ConfirmButton
                    name="change"
                    value={suspended ? "reopen" : "suspend"}
                    question={
                      suspended
                        ? `Reopen ${store.name}? Buyers will see it again.`
                        : `Suspend ${store.name}? Buyers will no longer see the store or its products.`
                    }
                    className="btn-outline !py-2"
                  >
                    {suspended ? "Reopen store" : "Suspend"}
                  </ConfirmButton>
                </form>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="card p-6 text-center text-sm text-slate-600">No stores found.</p>
      )}
    </div>
  );
}
