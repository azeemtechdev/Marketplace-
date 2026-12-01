import { BadgeCheck, MessageCircle, Store } from "lucide-react";
import { Logo } from "./Logo";

/** Shared frame for the log in and sign up pages. */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-4xl overflow-hidden md:grid-cols-[5fr_6fr] md:rounded-3xl md:border md:border-slate-200/80 md:bg-white md:shadow-lift">
      <aside className="relative hidden overflow-hidden bg-brand-900 p-10 text-white md:block">
        <div className="pattern-dots absolute inset-0" aria-hidden />
        <div aria-hidden className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-brand-500/40 blur-3xl" />
        <div aria-hidden className="absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-gold-400/20 blur-3xl" />
        <div className="relative flex h-full flex-col">
          <Logo light />
          <p className="mt-10 text-3xl font-extrabold leading-tight tracking-tight">
            The whole market,
            <span className="text-gold-300"> in your pocket.</span>
          </p>
          <ul className="mt-8 space-y-5 text-sm">
            {[
              [BadgeCheck, "Buy from real, verified sellers"],
              [MessageCircle, "Chat and agree a price before you pay"],
              [Store, "Open your own store for free"],
            ].map(([Icon, text]) => (
              <li key={text as string} className="flex items-center gap-3 text-brand-100">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon className="h-[18px] w-[18px] text-white" aria-hidden />
                </span>
                {text as string}
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <div className="space-y-5 py-4 md:p-10">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[15px] text-slate-500">{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}
