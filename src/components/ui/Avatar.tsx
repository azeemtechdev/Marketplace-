const TINTS = [
  "bg-brand-100 text-brand-800",
  "bg-gold-100 text-amber-900",
  "bg-sky-100 text-sky-900",
  "bg-rose-100 text-rose-900",
  "bg-violet-100 text-violet-900",
  "bg-orange-100 text-orange-900",
];

/** Round picture, or the first letter on a soft colour when there is no picture. */
export function Avatar({
  name,
  src,
  className = "h-11 w-11 text-base",
  square,
}: {
  name: string;
  src?: string | null;
  className?: string;
  square?: boolean;
}) {
  const letter = (name.trim().charAt(0) || "?").toUpperCase();
  const tint = TINTS[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % TINTS.length];
  const shape = square ? "rounded-2xl" : "rounded-full";
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`${className} ${shape} shrink-0 bg-slate-100 object-cover`} />
  ) : (
    <span
      aria-hidden
      className={`${className} ${shape} ${tint} flex shrink-0 items-center justify-center font-bold`}
    >
      {letter}
    </span>
  );
}
