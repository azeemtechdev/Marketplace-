import type { Metadata } from "next";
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
    <div className="card mx-auto max-w-xl space-y-4 p-6">
      <h1 className="text-xl font-bold">Edit product</h1>
      <ProductForm userId={auth.user.id} product={editable as EditableProduct} />
    </div>
  );
}
