import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { StoreForm } from "@/components/StoreForm";
import { storeLink } from "@/lib/config";
import { getCategories } from "@/lib/public-data";
import { createClient, getUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit store" };

export default async function EditStorePage() {
  const supabase = await createClient();
  const user = await getUser();
  if (!user) redirect("/login?next=/sell/edit");

  const [{ data: store }, categories] = await Promise.all([
    supabase
      .from("stores")
      .select("id, name, slug, description, category_id, state, city, logo_url, banner_url")
      .eq("owner_id", user.id)
      .maybeSingle(),
    getCategories(),
  ]);
  if (!store) redirect("/sell");

  // Phone numbers and address are private; only the owner and admins get them.
  const { data: contacts } = await supabase.rpc("store_contacts", { p_store_ids: [store.id] });
  const contact = ((contacts ?? []) as { phone: string | null; whatsapp: string | null; address: string | null }[])[0];

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <Link
          href="/sell"
          className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-900"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          My store
        </Link>
        <h1 className="page-title mt-2">Edit store</h1>
      </div>
      <StoreForm
        userId={user.id}
        categories={categories}
        storeAddress={storeLink(store.slug).replace(/^https?:\/\//, "")}
        store={{
          ...store,
          phone: contact?.phone ?? null,
          whatsapp: contact?.whatsapp ?? null,
          address: contact?.address ?? null,
        }}
      />
    </div>
  );
}
