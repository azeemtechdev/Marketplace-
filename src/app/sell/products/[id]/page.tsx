import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { ProductForm, type EditableProduct } from "@/components/ProductForm";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({
  params,
}: PageProps<"/sell/products/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/login?next=/sell/products/${id}`);

  const { data: product } = await supabase
    .from("products")
    .select("id, name, description, price, condition, stock, images, is_active, stores!inner(owner_id)")
    .eq("id", id)
    .eq("stores.owner_id", auth.user.id)
    .maybeSingle();
  if (!product) notFound();

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { stores, ...editable } = product;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <Link href="/sell" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-900">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          My store
        </Link>
        <h1 className="page-title mt-2">Edit product</h1>
      </div>
      <ProductForm userId={auth.user.id} product={editable as EditableProduct} />
    </div>
  );
}
