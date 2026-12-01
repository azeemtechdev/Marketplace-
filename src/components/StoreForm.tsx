"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Camera, ImagePlus, X } from "lucide-react";
import { saveStore } from "@/app/sell/actions";
import { NIGERIAN_STATES } from "@/lib/config";
import { compressPhoto, imageExtension, PHOTO_BANNER, PHOTO_LOGO } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";
import { Notice } from "./Notice";

export type EditableStore = {
  name: string;
  slug: string;
  description: string;
  category_id: string;
  state: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  logo_url: string | null;
  banner_url: string | null;
};

/** A picture that is either already saved (url) or just picked (file). */
type Picture = { url: string; file?: File } | null;

export function StoreForm({
  userId,
  store,
  categories,
  storeAddress,
}: {
  userId: string;
  store: EditableStore;
  categories: { id: string; name: string }[];
  storeAddress: string; // "yourapp.com/s/ade-gadgets", shown but not editable
}) {
  const [logo, setLogo] = useState<Picture>(store.logo_url ? { url: store.logo_url } : null);
  const [banner, setBanner] = useState<Picture>(store.banner_url ? { url: store.banner_url } : null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, startTransition] = useTransition();
  const previews = useRef<string[]>([]);

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function pick(files: FileList | null, set: (picture: Picture) => void) {
    const file = files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    previews.current.push(url);
    setError("");
    set({ url, file });
  }

  function submit(form: FormData) {
    setError("");
    startTransition(async () => {
      const supabase = createClient();
      const uploaded: string[] = [];
      const undo = async () => {
        if (uploaded.length > 0) await supabase.storage.from("store-assets").remove(uploaded);
      };

      // Compress and upload any newly picked picture; returns its public address.
      const store = async (picture: Picture, kind: "logo" | "banner") => {
        if (!picture) return "";
        if (!picture.file) return picture.url;
        setStatus(`Preparing your ${kind}...`);
        const copies = await compressPhoto(picture.file, [kind === "logo" ? PHOTO_LOGO : PHOTO_BANNER]);
        if (!copies) return null;
        const path = `${userId}/${kind}-${crypto.randomUUID()}.${imageExtension(copies[0])}`;
        const { error: uploadError } = await supabase.storage
          .from("store-assets")
          .upload(path, copies[0], { contentType: copies[0].type, cacheControl: "31536000" });
        if (uploadError) return null;
        uploaded.push(path);
        return supabase.storage.from("store-assets").getPublicUrl(path).data.publicUrl;
      };

      const logoUrl = await store(logo, "logo");
      const bannerUrl = logoUrl === null ? null : await store(banner, "banner");
      if (logoUrl === null || bannerUrl === null) {
        await undo();
        setStatus("");
        setError("A picture could not be uploaded. Try a different one, or check your connection.");
        return;
      }

      setStatus("Saving...");
      form.set("logo_url", logoUrl);
      form.set("banner_url", bannerUrl);
      const result = await saveStore(form); // redirects on success
      setStatus("");
      if (result?.error) {
        await undo();
        setError(result.error);
      }
    });
  }

  return (
    <form action={submit} className="space-y-5">
      <Notice error={error} />

      {/* ---------- pictures, laid out the way buyers will see them ---------- */}
      <fieldset className="card overflow-hidden">
        <legend className="sr-only">Store pictures</legend>
        <div className="relative h-32 bg-brand-900 sm:h-40">
          {banner ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={banner.url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="pattern-dots absolute inset-0" aria-hidden />
          )}
          <div className="absolute right-3 top-3 flex gap-2">
            {banner && (
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="chip bg-slate-900/70 text-white backdrop-blur"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
                Remove
              </button>
            )}
            <label className="chip cursor-pointer bg-white/95 text-slate-900 shadow-card">
              <ImagePlus className="h-3.5 w-3.5" aria-hidden />
              {banner ? "Change banner" : "Add banner"}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => pick(event.target.files, setBanner)}
              />
            </label>
          </div>
        </div>
        <div className="relative flex items-end gap-4 px-5 pb-5">
          <label className="group relative -mt-10 block h-24 w-24 shrink-0 cursor-pointer overflow-hidden rounded-2xl bg-slate-100 ring-4 ring-white">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo.url} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-3xl font-bold text-slate-400">
                {store.name.charAt(0).toUpperCase()}
              </span>
            )}
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/70 py-1 text-[11px] font-semibold text-white">
              <Camera className="h-3 w-3" aria-hidden />
              {logo ? "Change" : "Add logo"}
            </span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => pick(event.target.files, setLogo)}
            />
          </label>
          <div className="min-w-0 pb-1 text-sm text-slate-500">
            <p className="font-semibold text-slate-900">Logo and banner</p>
            <p>A square logo and a wide banner work best.</p>
            {logo && (
              <button type="button" onClick={() => setLogo(null)} className="link text-xs">
                Remove logo
              </button>
            )}
          </div>
        </div>
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="sr-only">About your store</legend>
        <label className="label">
          Store name
          <input className="input" name="name" required minLength={2} maxLength={60} defaultValue={store.name} />
        </label>
        <div>
          <p className="label">Store link</p>
          <p className="mt-1.5 break-all rounded-xl bg-slate-100 px-3.5 py-3 text-sm text-slate-600">
            {storeAddress}
          </p>
          <p className="hint">
            The link cannot be changed, so links you have already shared keep working.
          </p>
        </div>
        <label className="label">
          Market section
          <select className="input" name="category_id" required defaultValue={store.category_id}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          What do you sell?
          <textarea
            className="input"
            name="description"
            rows={4}
            maxLength={1000}
            defaultValue={store.description}
            placeholder="A sentence or two that tells buyers what to expect."
          />
        </label>
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <legend className="sr-only">Where you are</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">
            State
            <select className="input" name="state" required defaultValue={store.state ?? ""}>
              <option value="" disabled>
                Choose a state
              </option>
              {NIGERIAN_STATES.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </label>
          <label className="label">
            City or area
            <input className="input" name="city" maxLength={60} defaultValue={store.city ?? ""} />
          </label>
        </div>
        <label className="label">
          Shop address <span className="font-normal text-slate-400">(optional)</span>
          <input className="input" name="address" maxLength={200} defaultValue={store.address ?? ""} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">
            Phone <span className="font-normal text-slate-400">(optional)</span>
            <input className="input" type="tel" name="phone" maxLength={20} defaultValue={store.phone ?? ""} />
          </label>
          <label className="label">
            WhatsApp <span className="font-normal text-slate-400">(optional)</span>
            <input
              className="input"
              type="tel"
              name="whatsapp"
              maxLength={20}
              defaultValue={store.whatsapp ?? ""}
            />
          </label>
        </div>
        <p className="hint !mt-0">
          Your phone numbers and address are not shown to buyers. Only you and
          the market admins can see them.
        </p>
      </fieldset>

      <div className="flex gap-2">
        <button className="btn btn-lg flex-1 sm:flex-none" disabled={busy}>
          {busy ? status || "Please wait..." : "Save changes"}
        </button>
        <Link href="/sell" className="btn-ghost btn-lg">
          Cancel
        </Link>
      </div>
    </form>
  );
}
