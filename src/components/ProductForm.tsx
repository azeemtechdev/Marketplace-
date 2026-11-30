"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { deleteProduct, saveProduct } from "@/app/sell/products/actions";
import { Notice } from "./Notice";

const MAX_IMAGES = 8;
const MAX_SIDE = 1600; // photos are shrunk to this size before upload

export type EditableProduct = {
  id: string;
  name: string;
  description: string;
  price: number;
  condition: "new" | "used";
  stock: number;
  images: string[];
  is_active: boolean;
};

type Photo =
  | { key: string; url: string; file?: undefined } // already uploaded
  | { key: string; url: string; file: File }; // picked, not uploaded yet

/** Shrink a photo so uploads are fast and cheap on mobile data. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    return blob ?? file;
  } catch {
    return file;
  }
}

export function ProductForm({
  userId,
  product,
}: {
  userId: string;
  product?: EditableProduct;
}) {
  const [photos, setPhotos] = useState<Photo[]>(
    () => product?.images.map((url) => ({ key: url, url })) ?? [],
  );
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const previews = useRef<string[]>([]);

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function addFiles(files: FileList | null) {
    if (!files) return;
    setError("");
    const room = MAX_IMAGES - photos.length;
    const picked = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (picked.length > room) setError(`You can add up to ${MAX_IMAGES} photos.`);
    const added = picked.slice(0, Math.max(room, 0)).map((file) => {
      const url = URL.createObjectURL(file);
      previews.current.push(url);
      return { key: url, url, file };
    });
    setPhotos((current) => [...current, ...added]);
    if (fileInput.current) fileInput.current.value = "";
  }

  function makeMain(key: string) {
    setPhotos((current) => {
      const chosen = current.find((photo) => photo.key === key);
      return chosen ? [chosen, ...current.filter((photo) => photo.key !== key)] : current;
    });
  }

  function submit(form: FormData) {
    setError("");
    startTransition(async () => {
      const supabase = createClient();
      const urls: string[] = [];
      const uploaded: string[] = [];
      const pending = photos.filter((photo) => photo.file).length;
      let done = 0;

      for (const photo of photos) {
        if (!photo.file) {
          urls.push(photo.url);
          continue;
        }
        done += 1;
        setStatus(`Uploading photo ${done} of ${pending}...`);
        const blob = await shrink(photo.file);
        const extension =
          blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
        const path = `${userId}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from("product-images")
          .upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
        if (uploadError) {
          if (uploaded.length > 0) {
            await supabase.storage.from("product-images").remove(uploaded);
          }
          setStatus("");
          setError(
            "A photo could not be uploaded. Use a JPG, PNG or WebP image under 5 MB and check your connection.",
          );
          return;
        }
        uploaded.push(path);
        urls.push(supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl);
      }

      setStatus("Saving...");
      form.set("images", JSON.stringify(urls));
      const result = await saveProduct(form); // redirects on success
      setStatus("");
      if (result?.error) {
        if (uploaded.length > 0) {
          await supabase.storage.from("product-images").remove(uploaded);
        }
        setError(result.error);
      }
    });
  }

  function remove() {
    if (!product || !window.confirm(`Delete "${product.name}"? This cannot be undone.`)) return;
    setError("");
    startTransition(async () => {
      setStatus("Deleting...");
      const result = await deleteProduct(product.id);
      setStatus("");
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form action={submit} className="space-y-4">
      {product && <input type="hidden" name="id" value={product.id} />}
      <Notice error={error} />

      <fieldset>
        <legend className="label">Photos (up to {MAX_IMAGES})</legend>
        <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((photo, index) => (
            <li
              key={photo.key}
              className="relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt="" className="h-full w-full object-cover" />
              {index === 0 ? (
                <span className="absolute bottom-1 left-1 rounded bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  Main photo
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => makeMain(photo.key)}
                  className="absolute bottom-1 left-1 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-800"
                >
                  Make main
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setPhotos((current) => current.filter((item) => item.key !== photo.key))
                }
                aria-label="Remove photo"
                className="absolute right-1 top-1 h-6 w-6 rounded-full bg-black/60 text-sm leading-none text-white"
              >
                ×
              </button>
            </li>
          ))}
          {photos.length < MAX_IMAGES && (
            <li>
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-white text-center text-xs text-slate-600 hover:border-brand">
                <span className="text-2xl leading-none" aria-hidden>
                  +
                </span>
                Add photo
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="sr-only"
                  onChange={(event) => addFiles(event.target.files)}
                />
              </label>
            </li>
          )}
        </ul>
      </fieldset>

      <label className="label">
        Product name
        <input
          className="input"
          name="name"
          required
          minLength={2}
          maxLength={120}
          defaultValue={product?.name}
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="label">
          Price (₦)
          <input
            className="input"
            name="price"
            inputMode="decimal"
            pattern="[0-9, ]+(\.[0-9]{1,2})?"
            title="Numbers only, for example 250000"
            placeholder="250000"
            required
            defaultValue={product ? Number(product.price) : undefined}
          />
        </label>
        <label className="label">
          Quantity in stock
          <input
            className="input"
            name="stock"
            type="number"
            min={0}
            step={1}
            required
            defaultValue={product?.stock ?? 1}
          />
        </label>
        <label className="label">
          Condition
          <select className="input" name="condition" defaultValue={product?.condition ?? "new"}>
            <option value="new">New</option>
            <option value="used">Used</option>
          </select>
        </label>
      </div>

      <label className="label">
        Description
        <textarea
          className="input"
          name="description"
          rows={5}
          maxLength={5000}
          placeholder="Size, colour, model, what is included, delivery options..."
          defaultValue={product?.description}
        />
      </label>

      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          name="is_active"
          defaultChecked={product?.is_active ?? true}
          className="h-4 w-4 accent-teal-700"
        />
        Show this product to buyers
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <button className="btn disabled:opacity-60" disabled={busy}>
          {busy ? status || "Please wait..." : product ? "Save changes" : "Add product"}
        </button>
        <Link href="/sell" className="btn-outline">
          Cancel
        </Link>
        {product && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="ml-auto px-2 py-2 text-sm font-semibold text-red-700 hover:underline disabled:opacity-60"
          >
            Delete product
          </button>
        )}
      </div>
    </form>
  );
}
