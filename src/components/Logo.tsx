import Link from "next/link";
import { Store } from "lucide-react";
import { APP_NAME } from "@/lib/config";

export function Logo({ light }: { light?: boolean }) {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2" aria-label={`${APP_NAME} home`}>
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
          light ? "bg-white text-brand-700" : "bg-brand-600 text-white"
        }`}
      >
        <Store className="h-5 w-5" strokeWidth={2.25} aria-hidden />
      </span>
      <span
        className={`text-lg font-extrabold tracking-tight ${light ? "text-white" : "text-slate-900"}`}
      >
        {APP_NAME}
      </span>
    </Link>
  );
}
