import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/Notice";
import { signUp } from "../actions";

export const metadata: Metadata = { title: "Create an account" };

// /register?ref=<store slug>&next=<page to return to>
// "ref" is set when someone arrives through a seller's store link.
export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { error, ref, next } = (await searchParams) as Record<string, string>;
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";

  return (
    <div className="card mx-auto max-w-sm space-y-4 p-6">
      <div>
        <h1 className="text-xl font-bold">Create an account</h1>
        <p className="text-sm text-slate-600">
          One account lets you buy, and open a store whenever you are ready.
        </p>
      </div>
      <Notice error={error} />
      <form action={signUp} className="space-y-3">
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
          <input className="input" type="email" name="email" autoComplete="email" required />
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
          <span className="mt-1 block text-xs font-normal text-slate-500">
            At least 8 characters.
          </span>
        </label>
        <button className="btn w-full">Create account</button>
      </form>
      <p className="text-center text-sm text-slate-600">
        Already registered?{" "}
        <Link href={loginHref} className="font-medium text-brand hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
