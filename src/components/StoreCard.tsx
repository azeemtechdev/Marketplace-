import Link from "next/link";

export type StoreSummary = {
  id: string;
  name: string;
  slug: string;
  description: string;
  state: string | null;
  city: string | null;
  is_verified: boolean;
  rating_avg: number;
  rating_count: number;
};

export function StoreCard({ store }: { store: StoreSummary }) {
  return (
    <Link href={`/s/${store.slug}`} className="card block p-4 hover:border-brand">
      <div className="flex items-center gap-2">
        <h3 className="font-semibold">{store.name}</h3>
        {store.is_verified && (
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
            Verified
          </span>
        )}
      </div>
      {store.description && (
        <p className="mt-1 line-clamp-2 text-sm text-slate-600">{store.description}</p>
      )}
      <p className="mt-2 text-xs text-slate-500">
        {[store.city, store.state].filter(Boolean).join(", ") || "Nigeria"}
        {store.rating_count > 0 &&
          ` · ★ ${Number(store.rating_avg).toFixed(1)} (${store.rating_count})`}
      </p>
    </Link>
  );
}
