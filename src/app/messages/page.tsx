import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LiveRefresh } from "@/components/LiveRefresh";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Messages" };

const dateFormat = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

const one = <T,>(value: T | T[] | null): T | null =>
  Array.isArray(value) ? (value[0] ?? null) : value;

export default async function MessagesPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/messages");
  const userId = auth.user.id;

  const { data: conversations, error } = await supabase
    .from("conversations")
    .select(
      "id, buyer_id, last_message_at, last_message_preview, buyer_unread, seller_unread, stores(name), buyer:profiles!conversations_buyer_id_fkey(full_name)",
    )
    .not("last_message_at", "is", null)
    .order("last_message_at", { ascending: false })
    .limit(100);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <LiveRefresh />
      <h1 className="text-2xl font-bold">Messages</h1>

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          Could not load your messages. Please try again.
        </p>
      ) : conversations && conversations.length > 0 ? (
        <ul className="card divide-y divide-slate-100">
          {conversations.map((conversation) => {
            const iAmBuyer = conversation.buyer_id === userId;
            const unread = iAmBuyer ? conversation.buyer_unread : conversation.seller_unread;
            const title = iAmBuyer
              ? (one(conversation.stores)?.name ?? "Store")
              : one(conversation.buyer)?.full_name || "Customer";
            return (
              <li key={conversation.id}>
                <Link
                  href={`/messages/${conversation.id}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50"
                >
                  <span
                    aria-hidden
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-100 font-bold text-brand"
                  >
                    {title.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`truncate ${unread ? "font-bold" : "font-medium"}`}>
                        {title}
                        {!iAmBuyer && (
                          <span className="ml-1 text-xs font-normal text-slate-500">customer</span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-slate-500">
                        {dateFormat.format(new Date(conversation.last_message_at))}
                      </span>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-sm ${
                          unread ? "font-medium text-slate-900" : "text-slate-500"
                        }`}
                      >
                        {conversation.last_message_preview}
                      </span>
                      {unread > 0 && (
                        <span className="shrink-0 rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">
                          {unread}
                          <span className="sr-only"> unread</span>
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="card p-6 text-center text-sm text-slate-600">
          <p className="font-medium text-slate-800">No messages yet.</p>
          <p className="mt-1">
            Open a store and tap &quot;Chat with seller&quot; to start a conversation.
          </p>
          <Link href="/search" className="btn mt-3">
            Browse the market
          </Link>
        </div>
      )}
    </div>
  );
}
