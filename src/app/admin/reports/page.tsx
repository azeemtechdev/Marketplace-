import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { requireAdmin } from "@/lib/admin";
import { one } from "@/lib/config";
import { orderDate } from "@/lib/orders";
import { updateReport, updateStore } from "../actions";

const STATUSES = [
  ["open", "Open"],
  ["reviewing", "Reviewing"],
  ["resolved", "Resolved"],
  ["dismissed", "Dismissed"],
];

export default async function AdminReports({ searchParams }: PageProps<"/admin/reports">) {
  const params = (await searchParams) as Record<string, string>;
  const status = STATUSES.some(([value]) => value === params.status) ? params.status : "open";
  const { supabase } = await requireAdmin("/admin/reports");

  const { data: reports } = await supabase
    .from("reports")
    .select(
      "id, reason, details, status, admin_note, message_id, message_snapshot, product_id, created_at, reporter:profiles!reports_reporter_id_fkey(full_name), stores(id, name, slug, status), products(name)",
    )
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(100);
  const here = `/admin/reports?status=${status}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Reports</h1>
      <Notice error={params.error} message={params.message} />
      <div className="flex flex-wrap gap-2 text-sm">
        {STATUSES.map(([value, label]) => (
          <Link
            key={value}
            href={`/admin/reports?status=${value}`}
            className={`rounded-full px-3 py-1 font-medium ${
              status === value ? "bg-brand text-white" : "bg-white text-slate-700 ring-1 ring-slate-300"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {reports && reports.length > 0 ? (
        <ul className="space-y-3">
          {reports.map((report) => {
            const store = one(report.stores);
            const product = one(report.products);
            return (
              <li key={report.id} className="card space-y-3 p-4 text-sm">
                <div>
                  <p className="font-semibold">{report.reason}</p>
                  <p className="text-xs text-slate-500">
                    Reported by {one(report.reporter)?.full_name || "a user"} ·{" "}
                    {orderDate.format(new Date(report.created_at))}
                  </p>
                </div>
                <dl className="space-y-1">
                  {store && (
                    <div>
                      <dt className="inline text-slate-500">Store: </dt>
                      <dd className="inline">
                        <Link href={`/s/${store.slug}`} className="text-brand hover:underline">
                          {store.name}
                        </Link>
                        {store.status === "suspended" && " (suspended)"}
                      </dd>
                    </div>
                  )}
                  {report.product_id && (
                    <div>
                      <dt className="inline text-slate-500">Product: </dt>
                      <dd className="inline">
                        <Link href={`/p/${report.product_id}`} className="text-brand hover:underline">
                          {product?.name ?? "View product"}
                        </Link>
                      </dd>
                    </div>
                  )}
                  {report.message_snapshot && (
                    <div>
                      <dt className="text-slate-500">Reported chat message:</dt>
                      <dd className="mt-1 whitespace-pre-line break-words rounded-lg bg-slate-100 px-3 py-2">
                        {report.message_snapshot}
                      </dd>
                    </div>
                  )}
                  {report.details && (
                    <div>
                      <dt className="text-slate-500">What the reporter said:</dt>
                      <dd className="mt-1 whitespace-pre-line break-words">{report.details}</dd>
                    </div>
                  )}
                </dl>

                <form action={updateReport} className="space-y-2 border-t border-slate-100 pt-3">
                  <input type="hidden" name="report_id" value={report.id} />
                  <input type="hidden" name="back" value={here} />
                  <label className="label">
                    Your note (only admins see this)
                    <textarea
                      className="input"
                      name="admin_note"
                      rows={2}
                      maxLength={2000}
                      defaultValue={report.admin_note ?? ""}
                    />
                  </label>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="label">
                      Status
                      <select className="input" name="status" defaultValue={report.status}>
                        {STATUSES.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="btn">Save</button>
                  </div>
                </form>

                {store && store.status === "active" && (
                  <form action={updateStore}>
                    <input type="hidden" name="store_id" value={store.id} />
                    <input type="hidden" name="back" value={here} />
                    <ConfirmButton
                      name="change"
                      value="suspend"
                      question={`Suspend ${store.name}? Buyers will no longer see the store or its products.`}
                      className="text-sm font-semibold text-red-700 hover:underline"
                    >
                      Suspend {store.name}
                    </ConfirmButton>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="card p-6 text-center text-sm text-slate-600">
          No {status === "open" ? "open" : status} reports.
        </p>
      )}
    </div>
  );
}
