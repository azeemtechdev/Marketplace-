import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { Notice } from "@/components/Notice";
import { safeNext, UUID } from "@/lib/config";
import { REPORT_REASONS } from "@/lib/orders";
import { createClient } from "@/lib/supabase/server";
import { submitReport } from "./actions";

export const metadata: Metadata = { title: "Report a problem" };

// /report?store=<id> | ?product=<id> | ?message=<id>   (&next=<page to go back to>)
export default async function ReportPage({ searchParams }: PageProps<"/report">) {
  const params = (await searchParams) as Record<string, string>;
  const pick = (key: string) => (params[key] && UUID.test(params[key]) ? params[key] : null);
  const storeId = pick("store");
  const productId = pick("product");
  const messageId = pick("message");
  const next = safeNext(params.next);
  if (!storeId && !productId && !messageId) notFound();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    const query = new URLSearchParams(params).toString();
    redirect(`/login?next=${encodeURIComponent(`/report?${query}`)}`);
  }

  if (params.sent) {
    return (
      <div className="card mx-auto flex max-w-md flex-col items-center space-y-3 px-6 py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <CircleCheck className="h-7 w-7" aria-hidden />
        </span>
        <h1 className="text-xl font-extrabold">Report sent</h1>
        <p className="text-sm text-slate-600">
          Thank you. Our team will look into it. Do not send money to anyone
          you are not sure about.
        </p>
        <Link href={next} className="btn">
          Continue
        </Link>
      </div>
    );
  }

  // Show the person what they are reporting.
  let subject = "";
  if (messageId) {
    const { data } = await supabase
      .from("messages")
      .select("body")
      .eq("id", messageId)
      .maybeSingle();
    if (!data) notFound();
    subject = data.body ? `Message: "${data.body.slice(0, 200)}"` : "A photo or product card in your chat";
  } else if (productId) {
    const { data } = await supabase
      .from("products")
      .select("name, stores(name)")
      .eq("id", productId)
      .maybeSingle();
    if (!data) notFound();
    subject = `Product: ${data.name}`;
  } else if (storeId) {
    const { data } = await supabase.from("stores").select("name").eq("id", storeId).maybeSingle();
    if (!data) notFound();
    subject = `Store: ${data.name}`;
  }

  return (
    <div className="card mx-auto max-w-xl space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-extrabold">Report a problem</h1>
        <p className="mt-3 break-words rounded-xl bg-slate-100 px-3.5 py-3 text-sm font-medium text-slate-700">
          {subject}
        </p>
      </div>
      <Notice error={params.error} />
      <form action={submitReport} className="space-y-3">
        {storeId && <input type="hidden" name="store" value={storeId} />}
        {productId && <input type="hidden" name="product" value={productId} />}
        {messageId && <input type="hidden" name="message" value={messageId} />}
        <input type="hidden" name="next" value={next} />
        <label className="label">
          What is the problem?
          <select className="input" name="reason" required defaultValue="">
            <option value="" disabled>
              Choose a reason
            </option>
            {REPORT_REASONS.map((reason) => (
              <option key={reason}>{reason}</option>
            ))}
          </select>
        </label>
        <label className="label">
          Tell us what happened
          <textarea
            className="input"
            name="details"
            rows={4}
            maxLength={2000}
            placeholder="Dates, amounts and anything else that helps us check."
          />
        </label>
        <div className="flex gap-2">
          <button className="btn">Send report</button>
          <Link href={next} className="btn-ghost">
            Cancel
          </Link>
        </div>
        <p className="hint">
          The person you report is not told who reported them.
        </p>
      </form>
    </div>
  );
}
