import type { Metadata } from "next";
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
    <div className="card mx-auto max-w-xl space-y-4 p-6">
      <h1 className="text-xl font-bold">Add a product</h1>
      <ProductForm userId={auth.user.id} />
    </div>
  );
}
