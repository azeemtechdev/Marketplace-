import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { redirect } from "next/navigation";
import { ProductForm } from "@/components/ProductForm";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Add a product" };

export default async function NewProductPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/sell/products/new");

  const { data: store } = await supabase
    .from("stores")
    .select("id")
    .eq("owner_id", auth.user.id)
    .maybeSingle();
  if (!store) redirect("/sell");

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <Link href="/sell" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-900">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          My store
        </Link>
        <h1 className="page-title mt-2">Add a product</h1>
      </div>
      <ProductForm userId={auth.user.id} />
    </div>
  );
}
