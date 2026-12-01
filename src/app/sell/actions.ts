"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { NIGERIAN_STATES, SUPABASE_URL, UUID } from "@/lib/config";
import { createClient, getUser } from "@/lib/supabase/server";

const BUCKET = "store-assets";

export type StoreResult = { error: string };

/** Storage path of one of this user's own store pictures, or null. */
function ownAssetPath(url: string, userId: string) {
  const prefix = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;
  if (!url.startsWith(prefix)) return null;
  const path = url.slice(prefix.length);
  return /^[0-9a-f-]{36}\/[\w.-]+$/.test(path) && path.startsWith(`${userId}/`) ? path : null;
}

/** Saves changes to the seller's own store. The store link cannot be changed. */
export async function saveStore(form: FormData): Promise<StoreResult> {
  const supabase = await createClient();
  const user = await getUser();
  if (!user) redirect("/login?next=/sell/edit");

  const { data: store } = await supabase
    .from("stores")
    .select("id, slug, logo_url, banner_url")
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!store) redirect("/sell");

  const text = (key: string) => String(form.get(key) ?? "").trim();
  const name = text("name");
  const description = text("description");
  const categoryId = text("category_id");
  const state = text("state");
  const city = text("city");
  const address = text("address");
  const phone = text("phone");
  const whatsapp = text("whatsapp");
  const logoUrl = text("logo_url");
  const bannerUrl = text("banner_url");
  const isPhone = (value: string) => /^\+?[0-9 ]{10,15}$/.test(value);

  if (name.length < 2 || name.length > 60) return { error: "Store name must be 2 to 60 characters." };
  if (description.length > 1000) return { error: "The description is too long." };
  if (!UUID.test(categoryId)) return { error: "Please choose a market section." };
  if (!NIGERIAN_STATES.includes(state)) return { error: "Please choose your state." };
  if (city.length > 60 || address.length > 200) return { error: "The city or address is too long." };
  if (phone && !isPhone(phone)) return { error: "Please enter a valid phone number." };
  if (whatsapp && !isPhone(whatsapp)) return { error: "Please enter a valid WhatsApp number." };
  // Pictures must be ones this seller uploaded to our own storage.
  if ((logoUrl && !ownAssetPath(logoUrl, user.id)) || (bannerUrl && !ownAssetPath(bannerUrl, user.id))) {
    return { error: "A picture could not be saved. Please add it again." };
  }

  const { error } = await supabase
    .from("stores")
    .update({
      name,
      description,
      category_id: categoryId,
      state,
      city: city || null,
      address: address || null,
      phone: phone || null,
      whatsapp: whatsapp || null,
      logo_url: logoUrl || null,
      banner_url: bannerUrl || null,
    })
    .eq("id", store.id);
  if (error) {
    return {
      error:
        error.code === "23503"
          ? "That market section is not available. Please choose another."
          : "We could not save your store. Please try again.",
    };
  }

  // Delete pictures that were replaced or removed.
  const replaced = [
    [store.logo_url, logoUrl],
    [store.banner_url, bannerUrl],
  ]
    .filter(([before, after]) => before && before !== after)
    .map(([before]) => ownAssetPath(before as string, user.id))
    .filter((path): path is string => path !== null);
  if (replaced.length > 0) await supabase.storage.from(BUCKET).remove(replaced);

  revalidatePath("/", "layout");
  revalidateTag("market", { expire: 0 });
  redirect("/sell?saved=store");
}
