"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ImagePlus, Trash2, X } from "lucide-react";
import { compressPhoto, imageExtension, PHOTO_LARGE, PHOTO_SMALL } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";
import { deleteProduct, saveProduct } from "@/app/sell/products/actions";
import { Notice } from "./Notice";

const MAX_IMAGES = 8;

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
        setStatus(`Preparing photo ${done} of ${pending}...`);
        // Compress on this device before uploading: a large copy for the
        // product page (at most 250 KB) and a small one for lists and cards.
        const copies = await compressPhoto(photo.file, [PHOTO_LARGE, PHOTO_SMALL]);
        if (!copies) {
          if (uploaded.length > 0) {
            await supabase.storage.from("product-images").remove(uploaded);
          }
          setStatus("");
          setError(`We could not read "${photo.file.name}". Please try a different photo.`);
          return;
        }
        const [large, small] = copies;
        const id = crypto.randomUUID();
        const extension = imageExtension(large);
        const path = `${userId}/${id}-l.${extension}`;
        const files: [string, Blob][] = [
          [path, large],
          [`${userId}/${id}-s.${extension}`, small],
        ];

        let failed = false;
        for (const [filePath, blob] of files) {
          const { error: uploadError } = await supabase.storage
            .from("product-images")
            .upload(filePath, blob, { contentType: blob.type, cacheControl: "31536000" });
          if (uploadError) {
            failed = true;
            break;
          }
          uploaded.push(filePath);
        }
        if (failed) {
          if (uploaded.length > 0) {
            await supabase.storage.from("product-images").remove(uploaded);
          }
          setStatus("");
          setError(
            "A photo could not be uploaded. Check your connection and try again.",
          );
          return;
        }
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
    <form action={submit} className="space-y-5">
      {product && <input type="hidden" name="id" value={product.id} />}
      <Notice error={error} />

      <fieldset className="card p-5">
        <legend className="sr-only">Photos</legend>
        <p className="label">Photos</p>
        <p className="hint !mt-0.5">
          Up to {MAX_IMAGES}. Clear photos in good light sell faster. The first one is the cover.
          Photos are made smaller automatically, so they upload quickly.
        </p>
        <ul className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
          {photos.map((photo, index) => (
            <li
              key={photo.key}
              className="relative aspect-square overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt="" className="h-full w-full object-cover" />
              {index === 0 ? (
                <span className="absolute bottom-1.5 left-1.5 rounded-md bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  Cover
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => makeMain(photo.key)}
                  className="absolute bottom-1.5 left-1.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 shadow-card"
                >
                  Make cover
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setPhotos((current) => current.filter((item) => item.key !== photo.key))
                }
                aria-label="Remove photo"
                className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/70 text-white backdrop-blur"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          ))}
          {photos.length < MAX_IMAGES && (
            <li>
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-center text-xs font-semibold text-slate-600 transition hover:border-brand-500 hover:bg-brand-50 hover:text-brand-700">
                <ImagePlus className="h-6 w-6" strokeWidth={1.75} aria-hidden />
                Add photo
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(event) => addFiles(event.target.files)}
                />
              </label>
            </li>
          )}
        </ul>
      </fieldset>

      <div className="card space-y-4 p-5">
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

        <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            name="is_active"
            defaultChecked={product?.is_active ?? true}
            className="h-5 w-5 rounded accent-[var(--color-brand-600)]"
          />
          Show this product to buyers
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-lg flex-1 sm:flex-none" disabled={busy}>
          {busy ? status || "Please wait..." : product ? "Save changes" : "Add product"}
        </button>
        <Link href="/sell" className="btn-ghost btn-lg">
          Cancel
        </Link>
        {product && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="btn-ghost w-full text-red-700 hover:bg-red-50 sm:ml-auto sm:w-auto"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            Delete product
          </button>
        )}
      </div>
    </form>
  );
}
