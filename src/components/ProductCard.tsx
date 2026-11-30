import Link from "next/link";
import { formatNaira } from "@/lib/config";

export type ProductSummary = {
  id: string;
  name: string;
  price: number;
  condition: "new" | "used";
  stock: number;
  images: string[];
  // only set in search results, where products come from many stores
  store_name?: string;
  store_verified?: boolean;
  store_state?: string | null;
  store_city?: string | null;
};

export function ProductCard({ product }: { product: ProductSummary }) {
  return (
    <Link href={`/p/${product.id}`} className="card block overflow-hidden hover:border-brand">
      <div className="aspect-square bg-slate-100">
        {product.images?.[0] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.images[0]}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
          />
        )}
      </div>
      <div className="p-3">
        <p className="line-clamp-2 text-sm font-medium">{product.name}</p>
        <p className="mt-1 font-bold text-brand">{formatNaira(product.price)}</p>
        <p className="text-xs text-slate-500">
          {product.condition === "used" ? "Used" : "New"}
          {product.stock === 0 && " · Out of stock"}
        </p>
        {product.store_name && (
          <p className="mt-1 truncate text-xs text-slate-500">
            {product.store_name}
            {product.store_verified && <span className="text-emerald-700"> ✓</span>}
            {(product.store_city || product.store_state) &&
              ` · ${product.store_city || product.store_state}`}
          </p>
        )}
      </div>
    </Link>
  );
}
