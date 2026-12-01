import { BadgeCheck, Star } from "lucide-react";

export function VerifiedBadge({ label = true }: { label?: boolean }) {
  return label ? (
    <span className="chip bg-brand-50 text-brand-700">
      <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
      Verified
    </span>
  ) : (
    <BadgeCheck className="inline h-4 w-4 shrink-0 text-brand-600" aria-label="Verified seller" />
  );
}

/** "★ 4.8 (12)" — shows nothing until a store has reviews. */
export function Rating({
  value,
  count,
  className = "",
}: {
  value: number | string;
  count: number;
  className?: string;
}) {
  if (count <= 0) return null;
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <Star className="h-3.5 w-3.5 fill-gold-400 text-gold-400" aria-hidden />
      <span className="font-semibold text-slate-900">{Number(value).toFixed(1)}</span>
      <span className="text-slate-500">({count})</span>
    </span>
  );
}

export function Stars({ value, size = "h-4 w-4" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden
          className={`${size} ${
            star <= value ? "fill-gold-400 text-gold-400" : "fill-slate-200 text-slate-200"
          }`}
        />
      ))}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        {icon}
      </span>
      <p className="mt-4 text-base font-bold text-slate-900">{title}</p>
      {children && (
        <div className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">{children}</div>
      )}
    </div>
  );
}

export function SectionHeader({
  title,
  href,
  linkLabel = "See all",
}: {
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 className="section-title">{title}</h2>
      {href && (
        <a href={href} className="link shrink-0 text-sm">
          {linkLabel}
        </a>
      )}
    </div>
  );
}
