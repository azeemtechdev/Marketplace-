import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Notice } from "@/components/Notice";
import { getUser } from "@/lib/supabase/server";
import { updatePassword } from "../../actions";

export const metadata: Metadata = { title: "Change password" };

// Reached from the Account page, or from the link in a "forgot password" email.
export default async function PasswordPage({ searchParams }: PageProps<"/account/password">) {
  const { error } = (await searchParams) as Record<string, string>;
  if (!(await getUser())) redirect("/login?next=/account/password");
  const fromResetEmail = (await cookies()).get("pw_reset")?.value === "1";

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div>
        <Link
          href="/account"
          className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-900"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Account
        </Link>
        <h1 className="page-title mt-2">Choose a new password</h1>
      </div>
      <Notice error={error} />
      <form action={updatePassword} className="card space-y-4 p-5">
        {!fromResetEmail && (
          <label className="label">
            Current password
            <input
              className="input"
              type="password"
              name="current_password"
              autoComplete="current-password"
              required
            />
            <Link href="/forgot-password" className="link mt-2 inline-block text-sm font-medium">
              Forgot it?
            </Link>
          </label>
        )}
        <label className="label">
          New password
          <input
            className="input"
            type="password"
            name="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
          <span className="hint">At least 8 characters. Do not reuse one from another site.</span>
        </label>
        <button className="btn btn-lg w-full">Save password</button>
      </form>
    </div>
  );
}
