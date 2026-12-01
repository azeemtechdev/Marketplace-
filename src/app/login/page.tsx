import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { Notice } from "@/components/Notice";
import { signIn } from "../actions";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { notice, next } = (await searchParams) as Record<string, string>;
  // Fixed texts picked by a code, so a crafted link cannot put its own
  // words inside this page.
  const error = { wrong: "Wrong email or password.", expired: "That link has expired or was already used. Please log in." }[notice];
  const message = { confirm: "Check your email and tap the link to confirm your account." }[notice];
  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : "/register";

  return (
    <AuthShell title="Welcome back" subtitle="Log in to chat with sellers and track your orders.">
      <Notice error={error} message={message} />
      <form action={signIn} className="space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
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
            autoComplete="current-password"
            required
          />
          <Link href="/forgot-password" className="link mt-2 inline-block text-sm font-medium">
            Forgot your password?
          </Link>
        </label>
        <button className="btn btn-lg w-full">Log in</button>
      </form>
      <p className="text-center text-sm text-slate-600">
        New here?{" "}
        <Link href={registerHref} className="link">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
