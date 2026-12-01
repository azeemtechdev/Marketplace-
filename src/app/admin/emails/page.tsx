import { Send } from "lucide-react";
import { Notice } from "@/components/Notice";
import { requireAdmin } from "@/lib/admin";
import { one } from "@/lib/config";
import { orderDate } from "@/lib/orders";
import { sendTestEmail } from "../actions";

const STATUS: Record<string, { label: string; tone: string }> = {
  sent: { label: "Sent", tone: "bg-brand-50 text-brand-800" },
  not_set_up: { label: "Email not set up", tone: "bg-gold-100 text-amber-900" },
  off: { label: "User switched emails off", tone: "bg-slate-100 text-slate-600" },
  no_email: { label: "No confirmed email", tone: "bg-slate-100 text-slate-600" },
  limit: { label: "Hourly limit reached", tone: "bg-slate-100 text-slate-600" },
  error: { label: "Failed", tone: "bg-red-50 text-red-700" },
};

export default async function AdminEmails({ searchParams }: PageProps<"/admin/emails">) {
  const params = (await searchParams) as Record<string, string>;
  const { supabase } = await requireAdmin("/admin/emails");
  const { data: log } = await supabase
    .from("notification_log")
    .select("id, kind, subject, status, detail, created_at, recipient:profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Emails</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Sellers are emailed about new orders and messages, and buyers when their order
          moves. This page shows whether each one went out.
        </p>
      </div>
      <Notice error={params.error} message={params.message} />

      <form action={sendTestEmail} className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <input type="hidden" name="back" value="/admin/emails" />
        <p className="text-sm text-slate-600">Check the set-up by sending a test email to yourself.</p>
        <button className="btn">
          <Send className="h-4 w-4" aria-hidden />
          Send me a test email
        </button>
      </form>

      {log && log.length > 0 ? (
        <ul className="card divide-y divide-slate-100">
          {log.map((row) => {
            const status = STATUS[row.status] ?? { label: row.status, tone: "bg-slate-100 text-slate-600" };
            return (
              <li key={row.id} className="px-4 py-3 text-sm">
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{row.subject}</span>
                  <span className={`chip ${status.tone}`}>{status.label}</span>
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  To {one(row.recipient)?.full_name || "a user"} ·{" "}
                  {orderDate.format(new Date(row.created_at))}
                  {row.detail && (row.status === "error" || row.status === "not_set_up") && (
                    <span className="mt-1 block break-words text-slate-600">Reason: {row.detail}</span>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="card p-6 text-center text-sm text-slate-600">
          Nothing yet. An entry appears here each time an order is placed, an order moves, or
          someone gets a new message.
        </p>
      )}
    </div>
  );
}
