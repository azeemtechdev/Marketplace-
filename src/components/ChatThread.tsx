"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ImagePlus, Send, ShieldCheck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatNaira, thumbUrl } from "@/lib/config";
import { compressPhoto, imageExtension, PHOTO_CHAT } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";

export type ChatMessage = {
  id: string;
  sender_id: string;
  body: string;
  image_path: string | null;
  product_id: string | null;
  created_at: string;
};
export type ChatProduct = { id: string; name: string; price: number; images: string[] };

const FIELDS = "id, sender_id, body, image_path, product_id, created_at";
const PAGE = 50;

// Fixed time zone so the server and the phone print the same text.
const timeFormat = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  hour: "numeric",
  minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function ChatThread({
  conversationId,
  userId,
  initialMessages,
  initialProducts,
  hasEarlier: initialHasEarlier,
  attachProductId,
}: {
  conversationId: string;
  userId: string;
  initialMessages: ChatMessage[];
  initialProducts: Record<string, ChatProduct>;
  hasEarlier: boolean;
  attachProductId: string | null; // product the buyer came from, sent with their next message
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [messages, setMessages] = useState(initialMessages);
  const [products, setProducts] = useState(initialProducts);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [hasEarlier, setHasEarlier] = useState(initialHasEarlier);
  const [attached, setAttached] = useState(attachProductId);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);

  const list = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const stickToBottom = useRef(true);
  const latest = useRef(messages);
  const known = useRef({ products: new Set(Object.keys(initialProducts)), photos: new Set<string>() });

  useEffect(() => {
    latest.current = messages;
  }, [messages]);

  /** Add messages, skipping any we already have, keeping time order. */
  const merge = useCallback((incoming: ChatMessage[]) => {
    if (incoming.length === 0) return;
    setMessages((current) => {
      const ids = new Set(current.map((message) => message.id));
      const fresh = incoming.filter((message) => !ids.has(message.id));
      if (fresh.length === 0) return current;
      return [...current, ...fresh].sort((a, b) => a.created_at.localeCompare(b.created_at));
    });
  }, []);

  /** Load product cards and private photo links that messages refer to. */
  const loadExtras = useCallback(
    async (items: ChatMessage[]) => {
      const productIds = [
        ...new Set(items.map((item) => item.product_id).filter((id): id is string => !!id)),
      ].filter((id) => !known.current.products.has(id));
      const paths = [
        ...new Set(items.map((item) => item.image_path).filter((path): path is string => !!path)),
      ].filter((path) => !known.current.photos.has(path));
      productIds.forEach((id) => known.current.products.add(id));
      paths.forEach((path) => known.current.photos.add(path));

      if (productIds.length > 0) {
        const { data } = await supabase
          .from("products")
          .select("id, name, price, images")
          .in("id", productIds);
        if (data?.length) {
          setProducts((current) => ({
            ...current,
            ...Object.fromEntries(data.map((product) => [product.id, product as ChatProduct])),
          }));
        }
      }
      if (paths.length > 0) {
        const { data } = await supabase.storage.from("chat-images").createSignedUrls(paths, 6 * 3600);
        const found = (Array.isArray(data) ? data : []).filter((item) => item.path && item.signedUrl);
        if (found.length) {
          setPhotoUrls((current) => ({
            ...current,
            ...Object.fromEntries(found.map((item) => [item.path as string, item.signedUrl as string])),
          }));
        }
      }
    },
    [supabase],
  );

  const badgeRefreshed = useRef(false);
  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    // The request is only sent once .then() is called.
    supabase.rpc("mark_conversation_read", { p_conversation_id: conversationId }).then(() => {
      // Update the unread badge in the navigation, once per visit.
      if (!badgeRefreshed.current) {
        badgeRefreshed.current = true;
        router.refresh();
      }
    });
  }, [supabase, conversationId, router]);

  /** Fetch anything newer than what is on screen (backup for the live connection). */
  const catchUp = useCallback(async () => {
    const last = latest.current[latest.current.length - 1];
    let query = supabase
      .from("messages")
      .select(FIELDS)
      .eq("conversation_id", conversationId)
      .order("created_at")
      .limit(100);
    if (last) query = query.gte("created_at", last.created_at);
    const { data } = await query;
    const rows = (data ?? []) as ChatMessage[];
    const ids = new Set(latest.current.map((message) => message.id));
    if (rows.some((row) => !ids.has(row.id))) {
      merge(rows);
      void loadExtras(rows);
      if (rows.some((row) => !ids.has(row.id) && row.sender_id !== userId)) markRead();
    }
  }, [supabase, conversationId, userId, merge, loadExtras, markRead]);

  // First load: photo links and clear the unread badge.
  useEffect(() => {
    void loadExtras(initialMessages);
    markRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live updates, with a slower check as a backup when the connection drops.
  useEffect(() => {
    const channel = supabase
      .channel(`chat-${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const message = payload.new as ChatMessage;
          merge([message]);
          void loadExtras([message]);
          if (message.sender_id !== userId) markRead();
        },
      )
      .subscribe((status) => {
        setLive(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void catchUp();
      });

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void catchUp();
        markRead();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [supabase, conversationId, userId, merge, loadExtras, markRead, catchUp]);

  useEffect(() => {
    if (live) return;
    const timer = setInterval(() => void catchUp(), 8000);
    return () => clearInterval(timer);
  }, [live, catchUp]);

  // Keep the newest message in view unless the person scrolled up to read.
  useEffect(() => {
    if (stickToBottom.current && list.current) {
      list.current.scrollTop = list.current.scrollHeight;
    }
  }, [messages, photoUrls]);

  async function loadEarlier() {
    const oldest = messages[0];
    if (!oldest) return;
    const { data } = await supabase
      .from("messages")
      .select(FIELDS)
      .eq("conversation_id", conversationId)
      .lt("created_at", oldest.created_at)
      .order("created_at", { ascending: false })
      .limit(PAGE);
    const rows = (data ?? []) as ChatMessage[];
    stickToBottom.current = false;
    setHasEarlier(rows.length === PAGE);
    merge(rows);
    void loadExtras(rows);
  }

  async function post(values: { body?: string; image_path?: string }) {
    const { data, error: sendError } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        sender_id: userId,
        body: values.body ?? "",
        image_path: values.image_path ?? null,
        product_id: attached,
      })
      .select(FIELDS)
      .single();
    if (sendError || !data) {
      // P0001 = a message written for the user by the database (e.g. sending too fast)
      return sendError?.code === "P0001" ? sendError.message : false;
    }
    stickToBottom.current = true;
    setAttached(null);
    merge([data as ChatMessage]);
    void loadExtras([data as ChatMessage]);
    return true;
  }

  async function sendText() {
    const body = text.trim();
    if ((!body && !attached) || sending) return;
    setSending(true);
    setError("");
    const sent = await post({ body: body.slice(0, 4000) });
    if (sent === true) setText("");
    else setError(sent || "Message not sent. Check your connection and try again.");
    setSending(false);
  }

  async function sendPhoto(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = "";
    if (!file || sending) return;
    setSending(true);
    setError("");
    const copies = await compressPhoto(file, [PHOTO_CHAT]);
    if (!copies) {
      setError("We could not read that photo. Please try a different one.");
      setSending(false);
      return;
    }
    const blob = copies[0];
    const path = `${conversationId}/${crypto.randomUUID()}.${imageExtension(blob)}`;
    const { error: uploadError } = await supabase.storage
      .from("chat-images")
      .upload(path, blob, { contentType: blob.type });
    if (uploadError) {
      setError("Photo not sent. Check your connection and try again.");
    } else {
      const sent = await post({ image_path: path, body: text.trim().slice(0, 4000) });
      if (sent === true) {
        setText("");
      } else {
        setError(sent || "Photo not sent. Check your connection and try again.");
      }
    }
    setSending(false);
  }

  const attachedProduct = attached ? products[attached] : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={list}
        onScroll={(event) => {
          const box = event.currentTarget;
          stickToBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        }}
        className="flex-1 space-y-1.5 overflow-y-auto bg-slate-50 px-3 py-4 sm:px-5"
        aria-live="polite"
      >
        {hasEarlier && (
          <div className="text-center">
            <button
              type="button"
              onClick={loadEarlier}
              className="pill !min-h-8 text-xs"
            >
              Load earlier messages
            </button>
          </div>
        )}
        {messages.length === 0 && (
          <div className="mx-auto mt-10 max-w-xs text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
              <ShieldCheck className="h-7 w-7" aria-hidden />
            </span>
            <p className="mt-3 font-bold">Say hello</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Ask your question and agree a price. Keep your chat and payment
              arrangements here so there is a record.
            </p>
          </div>
        )}
        {messages.map((message, index) => {
          const mine = message.sender_id === userId;
          const date = new Date(message.created_at);
          const day = dayFormat.format(date);
          const previous = messages[index - 1];
          const showDay = !previous || dayFormat.format(new Date(previous.created_at)) !== day;
          const product = message.product_id ? products[message.product_id] : null;
          const photo = message.image_path ? photoUrls[message.image_path] : null;
          return (
            <div key={message.id}>
              {showDay && (
                <p className="py-3 text-center">
                  <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-slate-500 shadow-card ring-1 ring-slate-200/80">
                    {day}
                  </span>
                </p>
              )}
              <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[82%] rounded-[20px] px-3.5 py-2 text-[15px] leading-snug shadow-card sm:max-w-[70%] ${
                    mine
                      ? "rounded-br-md bg-brand-600 text-white"
                      : "rounded-bl-md bg-white text-slate-900 ring-1 ring-slate-200/80"
                  }`}
                >
                  <span className="sr-only">{mine ? "You: " : "Them: "}</span>
                  {message.product_id &&
                    (product ? (
                      <Link
                        href={`/p/${product.id}`}
                        className="-mx-1.5 mb-1.5 mt-0 flex items-center gap-2.5 rounded-2xl bg-white p-2 text-slate-900 ring-1 ring-slate-200/80"
                      >
                        <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                          {product.images?.[0] && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={thumbUrl(product.images[0])} alt="" className="h-full w-full object-cover" />
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="line-clamp-2 text-xs font-medium leading-snug">{product.name}</span>
                          <span className="block text-sm font-extrabold tracking-tight">
                            {formatNaira(product.price)}
                          </span>
                        </span>
                      </Link>
                    ) : (
                      <p className="mb-1 rounded-lg bg-white/80 p-2 text-xs text-slate-500">
                        Product no longer available
                      </p>
                    ))}
                  {message.image_path &&
                    (photo ? (
                      <a href={photo} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo}
                          alt="Photo"
                          className="-mx-1.5 mb-1.5 max-h-72 max-w-[calc(100%+0.75rem)] rounded-2xl object-contain"
                        />
                      </a>
                    ) : (
                      <p className="mb-1 flex h-32 w-40 items-center justify-center rounded-lg bg-black/10 text-xs">
                        Loading photo...
                      </p>
                    ))}
                  {message.body && (
                    <p className="whitespace-pre-wrap break-words">{message.body}</p>
                  )}
                  <p className={`mt-1 text-right text-[10px] font-medium ${mine ? "text-brand-100" : "text-slate-400"}`}>
                    {!mine && (
                      <Link
                        href={`/report?message=${message.id}&next=${encodeURIComponent(`/messages/${conversationId}`)}`}
                        className="mr-2 underline"
                      >
                        Report
                      </Link>
                    )}
                    {timeFormat.format(date)}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-slate-200/80 bg-white px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {error && (
          <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </p>
        )}
        {attachedProduct && (
          <div className="mb-2 flex items-center gap-2.5 rounded-2xl bg-slate-100 p-2">
            <span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-slate-200">
              {attachedProduct.images?.[0] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumbUrl(attachedProduct.images[0])} alt="" className="h-full w-full object-cover" />
              )}
            </span>
            <span className="min-w-0 flex-1 text-xs">
              <span className="block text-slate-500">Asking about</span>
              <span className="block truncate font-medium">
                {attachedProduct.name} · {formatNaira(attachedProduct.price)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setAttached(null)}
              aria-label="Remove product"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void sendText();
          }}
        >
          <label
            className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 ${
              sending ? "pointer-events-none opacity-50" : ""
            }`}
          >
            <ImagePlus className="h-[22px] w-[22px]" aria-hidden />
            <span className="sr-only">Send a photo</span>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={sending}
              onChange={(event) => void sendPhoto(event.target.files?.[0])}
            />
          </label>
          <textarea
            className="max-h-32 min-h-11 flex-1 resize-none rounded-3xl border border-transparent bg-slate-100 px-4 py-2.5 text-base outline-none transition placeholder:text-slate-500 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100"
            rows={1}
            value={text}
            maxLength={4000}
            placeholder="Type a message"
            aria-label="Message"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              // Enter sends on a computer; on phones Enter makes a new line.
              if (event.key === "Enter" && !event.shiftKey && window.matchMedia("(pointer: fine)").matches) {
                event.preventDefault();
                void sendText();
              }
            }}
          />
          <button
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white shadow-card transition hover:bg-brand-700 active:scale-95 disabled:opacity-50"
            disabled={sending || (!text.trim() && !attached)}
            aria-label="Send message"
          >
            <Send className="h-[18px] w-[18px]" aria-hidden />
          </button>
        </form>
      </div>
    </div>
  );
}
