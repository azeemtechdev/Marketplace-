import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { Notice } from "@/components/Notice";
import { requestPasswordReset } from "../actions";

export const metadata: Metadata = { title: "Forgot password" };

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  const { sent } = (await searchParams) as Record<string, string>;
  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter your email and we will send you a link to choose a new one."
    >
      {sent ? (
        <Notice message="If that email has an account, a link is on its way. Open it on this phone or computer, in this same browser." />
      ) : (
        <form action={requestPasswordReset} className="space-y-4">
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
          <button className="btn btn-lg w-full">Send me the link</button>
        </form>
      )}
      <p className="text-center text-sm text-slate-600">
        <Link href="/login" className="link">
          Back to log in
        </Link>
      </p>
    </AuthShell>
  );
}
