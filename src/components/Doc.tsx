import Link from "next/link";

/** Frame for long reading pages (Terms, Privacy, Help). */
export function Doc({
  title,
  intro,
  updated,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  updated?: string;
  children: React.ReactNode;
}) {
  return (
    <article className="mx-auto max-w-2xl">
      <header className="mb-8">
        <h1 className="page-title">{title}</h1>
        {updated && <p className="mt-1.5 text-sm text-slate-500">Last updated {updated}</p>}
        {intro && <div className="mt-4 text-[15px] leading-relaxed text-slate-700">{intro}</div>}
      </header>
      <div className="space-y-8">{children}</div>
      <footer className="mt-10 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-200 pt-5 text-sm">
        <Link href="/help" className="link">
          Help and safety
        </Link>
        <Link href="/terms" className="link">
          Terms of use
        </Link>
        <Link href="/privacy" className="link">
          Privacy policy
        </Link>
      </footer>
    </article>
  );
}

export function DocSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-slate-700 [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-1.5">
        {children}
      </div>
    </section>
  );
}
