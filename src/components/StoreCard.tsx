import Link from "next/link";
import { ChevronRight, MapPin } from "lucide-react";
import { Avatar } from "./ui/Avatar";
import { Rating, VerifiedBadge } from "./ui/bits";

export type StoreSummary = {
  id: string;
  name: string;
  slug: string;
  description: string;
  logo_url?: string | null;
  state: string | null;
  city: string | null;
  is_verified: boolean;
  rating_avg: number;
  rating_count: number;
};

export function StoreCard({ store }: { store: StoreSummary }) {
  const place = [store.city, store.state].filter(Boolean).join(", ");
  return (
    <Link href={`/s/${store.slug}`} className="card card-hover flex h-full items-center gap-3 p-4">
      <Avatar name={store.name} src={store.logo_url} square className="h-14 w-14 text-xl" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5">
          <span className="truncate font-bold text-slate-900">{store.name}</span>
          {store.is_verified && <VerifiedBadge label={false} />}
        </p>
        {store.description && (
          <p className="mt-0.5 truncate text-sm text-slate-500">{store.description}</p>
        )}
        <p className="mt-1 flex items-center gap-3 text-xs text-slate-500">
          <Rating value={store.rating_avg} count={store.rating_count} />
          <span className="flex min-w-0 items-center gap-0.5">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden />
            <span className="truncate">{place || "Nigeria"}</span>
          </span>
        </p>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" aria-hidden />
    </Link>
  );
}
