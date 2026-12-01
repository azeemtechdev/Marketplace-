"use client";

import { useRef, useState } from "react";
import { ImageOff } from "lucide-react";
import { thumbUrl } from "@/lib/config";

/** Swipeable photos with small previews underneath. */
export function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const track = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);

  if (images.length === 0) {
    return (
      <div className="flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl bg-slate-100 text-sm text-slate-400">
        <ImageOff className="h-10 w-10" strokeWidth={1.5} aria-hidden />
        No photo yet
      </div>
    );
  }

  const show = (index: number) =>
    track.current?.scrollTo({ left: index * track.current.clientWidth, behavior: "smooth" });

  return (
    <div>
      <div className="relative overflow-hidden rounded-3xl bg-slate-100 ring-1 ring-slate-200/80">
        <ul
          ref={track}
          onScroll={(event) => {
            const box = event.currentTarget;
            setCurrent(Math.round(box.scrollLeft / box.clientWidth));
          }}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {images.map((url, index) => (
            <li
              key={url}
              className="aspect-square w-full shrink-0 snap-center bg-cover bg-center"
              // the small copy (usually already downloaded from the list) fills in at once
              style={{ backgroundImage: `url("${thumbUrl(url)}")` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={index === 0 ? name : `${name}, photo ${index + 1}`}
                loading={index === 0 ? "eager" : "lazy"}
                fetchPriority={index === 0 ? "high" : "auto"}
                decoding="async"
                className="h-full w-full object-cover"
              />
            </li>
          ))}
        </ul>
        {images.length > 1 && (
          <span className="absolute bottom-3 right-3 rounded-full bg-slate-900/70 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">
            {current + 1} / {images.length}
          </span>
        )}
      </div>

      {images.length > 1 && (
        <ul className="-mx-1 mt-2 flex gap-3 overflow-x-auto p-1 [scrollbar-width:none]">
          {images.map((url, index) => (
            <li key={url}>
              <button
                type="button"
                onClick={() => show(index)}
                aria-label={`Show photo ${index + 1}`}
                aria-current={index === current}
                className={`block h-16 w-16 overflow-hidden rounded-xl ring-2 ring-offset-2 ring-offset-[var(--color-canvas)] transition ${
                  index === current ? "ring-brand-600" : "ring-transparent hover:ring-slate-300"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbUrl(url)} alt="" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
