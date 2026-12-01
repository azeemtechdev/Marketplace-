"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { SUPABASE_URL } from "@/lib/config";
import { createClient, getUser } from "@/lib/supabase/server";

const BUCKET = "product-images";
const MAX_IMAGES = 8;

export type ProductResult = { error: string };

async function getSellerStore() {
  const supabase = await createClient();
  const auth = { user: await getUser() };
  if (!auth.user) redirect("/login?next=/sell");
  const { data: store } = await supabase
    .from("stores")
    .select("id, slug")
    .eq("owner_id", auth.user.id)
    .maybeSingle();
  if (!store) redirect("/sell");
  return { supabase, user: auth.user, store };
}

/** Storage path of one of this user's own product photos, or null. */
function ownImagePath(url: string, userId: string) {
  const prefix = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;
  if (!url.startsWith(prefix)) return null;
  const path = url.slice(prefix.length);
  return /^[0-9a-f-]{36}\/[\w.-]+$/.test(path) && path.startsWith(`${userId}/`)
    ? path
    : null;
}

async function removeImages(
  supabase: Awaited<ReturnType<typeof createClient>>,
  urls: string[],
  userId: string,
) {
  const paths = urls
    .map((url) => ownImagePath(url, userId))
    .filter((path): path is string => path !== null)
    // a large photo ("-l.webp") has a small copy ("-s.webp") to remove too
    .flatMap((path) => {
      const small = path.replace(/-l\.(webp|jpg)$/, "-s.$1");
      return small === path ? [path] : [path, small];
    });
  if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths);
}

/** Create a product, or update it when the form carries an id. */
export async function saveProduct(form: FormData): Promise<ProductResult> {
  const { supabase, user, store } = await getSellerStore();
  const text = (key: string) => String(form.get(key) ?? "").trim();

  const id = text("id");
  const name = text("name");
  const description = text("description");
  const price = Number(text("price").replace(/[,\s₦]/g, ""));
  const stock = Number(text("stock"));
  const condition = text("condition") === "used" ? "used" : "new";

  let images: string[] = [];
  try {
    const parsed: unknown = JSON.parse(text("images") || "[]");
    if (Array.isArray(parsed)) images = parsed.map(String);
  } catch {
    return { error: "Something went wrong with the photos. Please try again." };
  }

  if (name.length < 2 || name.length > 120) {
    return { error: "Product name must be 2 to 120 characters." };
  }
  if (description.length > 5000) return { error: "Description is too long." };
  if (!Number.isFinite(price) || price < 0 || price > 9_999_999_999) {
    return { error: "Please enter a valid price in naira." };
  }
  if (!Number.isInteger(stock) || stock < 0 || stock > 1_000_000) {
    return { error: "Quantity in stock must be a whole number." };
  }
  if (images.length > MAX_IMAGES) {
    return { error: `You can add up to ${MAX_IMAGES} photos.` };
  }
  if (images.some((url) => !ownImagePath(url, user.id))) {
    return { error: "One of the photos could not be saved. Please add it again." };
  }

  const values = {
    name,
    description,
    price: Math.round(price * 100) / 100,
    stock,
    condition,
    images,
    is_active: form.get("is_active") === "on",
  };

  if (id) {
    const { data: before } = await supabase
      .from("products")
      .select("images")
      .eq("id", id)
      .eq("store_id", store.id)
      .maybeSingle();
    if (!before) return { error: "Product not found." };

    const { error } = await supabase
      .from("products")
      .update(values)
      .eq("id", id)
      .eq("store_id", store.id);
    if (error) return { error: "We could not save the product. Please try again." };

    const removed = (before.images as string[]).filter((url) => !images.includes(url));
    await removeImages(supabase, removed, user.id);
  } else {
    const { error } = await supabase
      .from("products")
      .insert({ ...values, store_id: store.id });
    if (error) {
      return {
        error:
          error.code === "42501"
            ? "Your store cannot add products right now."
            : error.code === "P0001"
              ? error.message
            : "We could not save the product. Please try again.",
      };
    }
  }

  revalidatePath("/sell");
  revalidatePath(`/s/${store.slug}`);
  revalidateTag("market", { expire: 0 }); // home and section lists show the change at once
  redirect(`/sell?saved=${id ? "updated" : "added"}`);
}

export async function deleteProduct(id: string): Promise<ProductResult> {
  const { supabase, user, store } = await getSellerStore();

  const { data: removed, error } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .eq("store_id", store.id)
    .select("images");
  if (error || !removed?.length) {
    return { error: "We could not delete the product. Please try again." };
  }
  await removeImages(supabase, removed[0].images as string[], user.id);

  revalidatePath("/sell");
  revalidatePath(`/s/${store.slug}`);
  revalidateTag("market", { expire: 0 }); // gone from lists at once
  redirect("/sell?saved=deleted");
}
