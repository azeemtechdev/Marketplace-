import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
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
      "id, buyer_id, store_id, stores(name, slug, is_verified), buyer:profiles!conversations_buyer_id_fkey(full_name)",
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
    <div className="mx-auto flex h-[calc(100dvh-12rem)] sm:h-[calc(100dvh-8.5rem)] min-h-96 max-w-xl flex-col">
      <div className="flex items-center gap-3 pb-3">
        <Link href="/messages" aria-label="Back to messages" className="text-xl text-brand">
          ←
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold">
            {title}
            {iAmBuyer && store?.is_verified && (
              <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 align-middle text-xs font-medium text-emerald-800">
                Verified
              </span>
            )}
          </h1>
          {iAmBuyer && store ? (
            <Link href={`/s/${store.slug}`} className="text-xs text-brand hover:underline">
              View store
            </Link>
          ) : (
            <p className="text-xs text-slate-500">Customer</p>
          )}
        </div>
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
