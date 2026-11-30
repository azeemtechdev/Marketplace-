import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/Notice";
import { signIn } from "../actions";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, message, next } = (await searchParams) as Record<string, string>;
  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : "/register";

  return (
    <div className="card mx-auto max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-bold">Log in</h1>
      <Notice error={error} message={message} />
      <form action={signIn} className="space-y-3">
        <input type="hidden" name="next" value={next ?? ""} />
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
            autoComplete="current-password"
            required
          />
        </label>
        <button className="btn w-full">Log in</button>
      </form>
      <p className="text-center text-sm text-slate-600">
        New here?{" "}
        <Link href={registerHref} className="font-medium text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
