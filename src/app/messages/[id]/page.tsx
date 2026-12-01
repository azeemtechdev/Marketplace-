import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/bits";
import { ChatThread, type ChatMessage, type ChatProduct } from "@/components/ChatThread";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Chat" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 50;

const one = <T,>(value: T | T[] | null): T | null =>
  Array.isArray(value) ? (value[0] ?? null) : value;

export default async function ChatPage({ params, searchParams }: PageProps<"/messages/[id]">) {
  const { id } = await params;
  const asked = (await searchParams).product;
  const askedProductId = typeof asked === "string" && UUID.test(asked) ? asked : null;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/login?next=/messages/${id}`);
  const userId = auth.user.id;

  // Security rules only return the conversation to its two members.
  const { data: conversation } = await supabase
    .from("conversations")
    .select(
      "id, buyer_id, store_id, stores(name, slug, logo_url, is_verified), buyer:profiles!conversations_buyer_id_fkey(full_name, avatar_url)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!conversation) notFound();

  const { data: latest } = await supabase
    .from("messages")
    .select("id, sender_id, body, image_path, product_id, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: false })
    .limit(PAGE);
  const messages = ((latest ?? []) as ChatMessage[]).reverse();

  const iAmBuyer = conversation.buyer_id === userId;
  const productIds = [
    ...new Set([
      ...messages.map((message) => message.product_id).filter((value): value is string => !!value),
      ...(iAmBuyer && askedProductId ? [askedProductId] : []),
    ]),
  ];
  const { data: productRows } = productIds.length
    ? await supabase
        .from("products")
        .select("id, name, price, images, store_id")
        .in("id", productIds)
    : { data: [] };
  const products: Record<string, ChatProduct> = {};
  for (const row of productRows ?? []) {
    if (row.store_id === conversation.store_id) products[row.id] = row;
  }

  const store = one(conversation.stores);
  const title = iAmBuyer
    ? (store?.name ?? "Store")
    : one(conversation.buyer)?.full_name || "Customer";

  return (
    // Fills the screen under the top bar on phones, like a messaging app.
    <div className="-mx-4 -mb-28 -mt-5 flex h-[calc(100dvh-3.5rem)] flex-col bg-white md:mx-auto md:my-0 md:h-[calc(100dvh-9rem)] md:max-w-2xl md:overflow-hidden md:rounded-2xl md:border md:border-slate-200/80 md:shadow-card">
      <div className="flex items-center gap-3 border-b border-slate-200/80 px-3 py-2.5">
        <Link
          href="/messages"
          aria-label="Back to chats"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Link>
        <Avatar
          name={title}
          src={iAmBuyer ? store?.logo_url : one(conversation.buyer)?.avatar_url}
          square={iAmBuyer}
          className="h-10 w-10 text-base"
        />
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-1.5 text-base font-bold leading-tight">
            <span className="truncate">{title}</span>
            {iAmBuyer && store?.is_verified && <VerifiedBadge label={false} />}
          </h1>
          <p className="text-xs text-slate-500">{iAmBuyer ? "Seller" : "Customer"}</p>
        </div>
        {iAmBuyer && store && (
          <Link href={`/s/${store.slug}`} className="btn-outline btn-sm shrink-0">
            View store
          </Link>
        )}
      </div>

      <ChatThread
        conversationId={id}
        userId={userId}
        initialMessages={messages}
        initialProducts={products}
        hasEarlier={(latest?.length ?? 0) === PAGE}
        attachProductId={
          iAmBuyer && askedProductId && products[askedProductId] ? askedProductId : null
        }
      />
    </div>
  );
}
