import Link from "next/link";
import { ImageOff, MapPin } from "lucide-react";
import { formatNaira, thumbUrl } from "@/lib/config";
import { VerifiedBadge } from "./ui/bits";

export type ProductSummary = {
  id: string;
  name: string;
  price: number;
  condition: "new" | "used";
  stock: number;
  images: string[];
  // only set where products from many stores are mixed (home, search)
  store_name?: string;
  store_verified?: boolean;
  store_state?: string | null;
  store_city?: string | null;
};

export function ProductCard({ product }: { product: ProductSummary }) {
  const soldOut = product.stock === 0;
  const place = product.store_city || product.store_state;
  return (
    <Link href={`/p/${product.id}`} className="card card-hover group flex h-full flex-col overflow-hidden">
      <div className="relative aspect-square overflow-hidden bg-slate-100">
        {product.images?.[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbUrl(product.images[0])}
            alt=""
            loading="lazy"
            className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${
              soldOut ? "opacity-60 grayscale" : ""
            }`}
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-slate-300">
            <ImageOff className="h-8 w-8" strokeWidth={1.5} aria-hidden />
          </span>
        )}
        <span className="absolute left-2 top-2 flex gap-1">
          {product.condition === "used" && (
            <span className="chip bg-white/95 text-slate-700 shadow-card">Used</span>
          )}
          {soldOut && <span className="chip bg-slate-900/85 text-white">Sold out</span>}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="line-clamp-2 text-sm font-medium leading-snug text-slate-800">{product.name}</p>
        <p className="mt-1.5 text-[17px] font-extrabold tracking-tight text-slate-900">
          {formatNaira(product.price)}
        </p>
        {product.store_name && (
          <p className="mt-auto flex items-center gap-1 pt-2 text-xs text-slate-500">
            <span className="truncate">{product.store_name}</span>
            {product.store_verified && <VerifiedBadge label={false} />}
            {place && (
              <span className="ml-auto flex shrink-0 items-center gap-0.5">
                <MapPin className="h-3 w-3" aria-hidden />
                {place}
              </span>
            )}
          </p>
        )}
      </div>
    </Link>
  );
}

export function ProductGrid({ products }: { products: ProductSummary[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}
