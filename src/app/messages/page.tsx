import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { LiveRefresh } from "@/components/LiveRefresh";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/bits";
import { one } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Chats" };

const zone = { timeZone: "Africa/Lagos" } as const;
const dayKey = new Intl.DateTimeFormat("en-CA", zone);
const timeFormat = new Intl.DateTimeFormat("en-NG", { ...zone, hour: "numeric", minute: "2-digit" });
const dateFormat = new Intl.DateTimeFormat("en-NG", { ...zone, day: "numeric", month: "short" });

/** Time for today's messages, date for older ones. */
function when(value: string) {
  const date = new Date(value);
  return dayKey.format(date) === dayKey.format(new Date())
    ? timeFormat.format(date)
    : dateFormat.format(date);
}

export default async function MessagesPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/messages");
  const userId = auth.user.id;

  const { data: conversations, error } = await supabase
    .from("conversations")
    .select(
      "id, buyer_id, last_message_at, last_message_preview, buyer_unread, seller_unread, stores(name, logo_url), buyer:profiles!conversations_buyer_id_fkey(full_name, avatar_url)",
    )
    .not("last_message_at", "is", null)
    .order("last_message_at", { ascending: false })
    .limit(100);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <LiveRefresh />
      <h1 className="page-title">Chats</h1>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
          Could not load your messages. Please try again.
        </p>
      ) : conversations && conversations.length > 0 ? (
        <ul className="card divide-y divide-slate-100 overflow-hidden">
          {conversations.map((conversation) => {
            const iAmBuyer = conversation.buyer_id === userId;
            const unread = iAmBuyer ? conversation.buyer_unread : conversation.seller_unread;
            const store = one(conversation.stores);
            const buyer = one(conversation.buyer);
            const title = iAmBuyer ? (store?.name ?? "Store") : buyer?.full_name || "Customer";
            return (
              <li key={conversation.id}>
                <Link
                  href={`/messages/${conversation.id}`}
                  className="flex items-center gap-3.5 px-4 py-3.5 transition hover:bg-slate-50"
                >
                  <Avatar
                    name={title}
                    src={iAmBuyer ? store?.logo_url : buyer?.avatar_url}
                    square={iAmBuyer}
                    className="h-12 w-12 text-lg"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`truncate ${unread ? "font-extrabold" : "font-semibold"}`}>
                        {title}
                        {!iAmBuyer && (
                          <span className="chip ml-2 bg-slate-100 !py-0.5 align-middle text-slate-600">
                            Customer
                          </span>
                        )}
                      </span>
                      <span
                        className={`shrink-0 text-xs ${unread ? "font-bold text-brand-700" : "text-slate-400"}`}
                      >
                        {when(conversation.last_message_at)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-sm ${
                          unread ? "font-semibold text-slate-900" : "text-slate-500"
                        }`}
                      >
                        {conversation.last_message_preview}
                      </span>
                      {unread > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white">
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
        <EmptyState icon={<MessageCircle className="h-7 w-7" aria-hidden />} title="No chats yet">
          <p>Open a store or a product and tap &ldquo;Chat with seller&rdquo; to ask a question.</p>
          <Link href="/search" className="btn mt-4">
            Browse the market
          </Link>
        </EmptyState>
      )}
    </div>
  );
}
