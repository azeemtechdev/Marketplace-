import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { Notice } from "@/components/Notice";
import { Avatar } from "@/components/ui/Avatar";
import { createClient } from "@/lib/supabase/server";
import { signUp } from "../actions";

export const metadata: Metadata = { title: "Create an account" };

// /register?ref=<store slug>&next=<page to return to>
// "ref" is set when someone arrives through a seller's store link.
export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { error, ref, next } = (await searchParams) as Record<string, string>;
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";

  const supabase = await createClient();
  const { data: store } = ref
    ? await supabase.from("stores").select("name, logo_url").eq("slug", ref.toLowerCase()).maybeSingle()
    : { data: null };

  return (
    <AuthShell
      title="Create your account"
      subtitle="One account lets you buy, and open a store whenever you are ready."
    >
      {store && (
        <p className="flex items-center gap-3 rounded-xl bg-brand-50 px-3.5 py-3 text-sm text-brand-900">
          <Avatar name={store.name} src={store.logo_url} square className="h-9 w-9 text-sm" />
          <span>
            You are joining to shop at <strong>{store.name}</strong>
          </span>
        </p>
      )}
      <Notice error={error} />
      <form action={signUp} className="space-y-4">
        <input type="hidden" name="ref" value={ref ?? ""} />
        <input type="hidden" name="next" value={next ?? ""} />
        <label className="label">
          Full name
          <input className="input" name="full_name" autoComplete="name" required maxLength={80} />
        </label>
        <label className="label">
          Phone number
          <input
            className="input"
            type="tel"
            name="phone"
            autoComplete="tel"
            placeholder="0801 234 5678"
            required
          />
        </label>
        <label className="label">
          Email
          <input
            className="input"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
          />
        </label>
        <label className="label">
          Password
          <input
            className="input"
            type="password"
            name="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
          <span className="hint">At least 8 characters.</span>
        </label>
        <button className="btn btn-lg w-full">Create account</button>
        <p className="text-center text-xs leading-relaxed text-slate-500">
          By creating an account you agree to our{" "}
          <Link href="/terms" className="underline hover:text-slate-900">
            terms of use
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline hover:text-slate-900">
            privacy policy
          </Link>
          .
        </p>
      </form>
      <p className="text-center text-sm text-slate-600">
        Already registered?{" "}
        <Link href={loginHref} className="link">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
