import Link from "next/link";
import { Compass } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-50 text-brand-700">
        <Compass className="h-8 w-8" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-extrabold">We could not find that page</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-slate-500">
        The link may be wrong, or the store or product may no longer be here.
      </p>
      <div className="mt-6 flex gap-2">
        <Link href="/" className="btn">
          Back to the market
        </Link>
        <Link href="/search" className="btn-outline">
          Search
        </Link>
      </div>
    </div>
  );
}
