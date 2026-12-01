import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, KeyRound, LogOut, MessageCircle, Package, ShieldCheck, Store } from "lucide-react";
import { InstallCard } from "@/components/InstallApp";
import { Notice } from "@/components/Notice";
import { Avatar } from "@/components/ui/Avatar";
import { createClient, getUser } from "@/lib/supabase/server";
import { signOut, updateProfile } from "../actions";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const { error, message } = (await searchParams) as Record<string, string>;
  const supabase = await createClient();
  const auth = { user: await getUser() };
  if (!auth.user) redirect("/login?next=/account");

  const [{ data: profile }, { data: contact }, { data: store }, { data: isAdmin }] = await Promise.all([
    supabase.from("profiles").select("full_name, avatar_url").eq("id", auth.user.id).maybeSingle(),
    supabase.from("profile_private").select("phone, email_notifications").eq("id", auth.user.id).maybeSingle(),
    supabase.from("stores").select("name").eq("owner_id", auth.user.id).maybeSingle(),
    supabase.rpc("is_admin"),
  ]);
  const name = profile?.full_name || "Your account";

  const links = [
    { href: "/orders", icon: Package, label: "My orders", note: "Track what you bought" },
    { href: "/messages", icon: MessageCircle, label: "Chats", note: "Messages with sellers and customers" },
    {
      href: "/sell",
      icon: Store,
      label: store ? store.name : "Open your store",
      note: store ? "Products, orders and your store link" : "Start selling in two minutes",
    },
    ...(isAdmin === true
      ? [{ href: "/admin", icon: ShieldCheck, label: "Admin", note: "Reports, stores and sections" }]
      : []),
  ];

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <section className="flex items-center gap-4">
        <Avatar name={name} src={profile?.avatar_url} className="h-16 w-16 text-2xl" />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-extrabold">{name}</h1>
          <p className="truncate text-sm text-slate-500">{auth.user.email}</p>
        </div>
      </section>

      <nav aria-label="Account" className="card divide-y divide-slate-100 overflow-hidden">
        {links.map(({ href, icon: Icon, label, note }) => (
          <Link key={href} href={href} className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-slate-50">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-900">{label}</span>
              <span className="block truncate text-[13px] text-slate-500">{note}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" aria-hidden />
          </Link>
        ))}
      </nav>

      <InstallCard />

      <section className="card space-y-4 p-5">
        <h2 className="font-bold">Your details</h2>
        <Notice error={error} message={message} />
        <form action={updateProfile} className="space-y-4">
          <label className="label">
            Full name
            <input
              className="input"
              name="full_name"
              autoComplete="name"
              defaultValue={profile?.full_name ?? ""}
              required
              maxLength={80}
            />
          </label>
          <label className="label">
            Phone number
            <input
              className="input"
              type="tel"
              name="phone"
              autoComplete="tel"
              defaultValue={contact?.phone ?? ""}
              placeholder="0801 234 5678"
            />
            <span className="hint">Only shared with a seller when you place an order.</span>
          </label>
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5 text-sm">
            <input
              type="checkbox"
              name="email_notifications"
              defaultChecked={contact?.email_notifications ?? true}
              className="mt-0.5 h-5 w-5 shrink-0 rounded accent-[var(--color-brand-600)]"
            />
            <span>
              <span className="block font-semibold text-slate-900">Email me about orders and messages</span>
              <span className="block text-[13px] text-slate-500">
                New orders, order updates, and when someone messages you while you are away.
              </span>
            </span>
          </label>
          <button className="btn">Save details</button>
        </form>
      </section>

      <Link href="/account/password" className="btn-outline w-full">
        <KeyRound className="h-4 w-4" aria-hidden />
        Change password
      </Link>

      <nav aria-label="Help and legal" className="card divide-y divide-slate-100 overflow-hidden text-sm">
        {[
          ["/help", "Help and safety"],
          ["/terms", "Terms of use"],
          ["/privacy", "Privacy policy"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="flex items-center justify-between px-4 py-3.5 font-medium transition hover:bg-slate-50">
            {label}
            <ChevronRight className="h-4 w-4 text-slate-300" aria-hidden />
          </Link>
        ))}
      </nav>

      <form action={signOut}>
        <button className="btn-outline w-full text-red-700">
          <LogOut className="h-4 w-4" aria-hidden />
          Log out
        </button>
      </form>
    </div>
  );
}
