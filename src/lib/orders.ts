export type OrderStatus =
  | "pending"
  | "confirmed"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export const ORDER_STATUS: Record<OrderStatus, { label: string; badge: string }> = {
  pending: { label: "Waiting for seller", badge: "bg-amber-100 text-amber-900" },
  confirmed: { label: "Confirmed", badge: "bg-sky-100 text-sky-900" },
  out_for_delivery: { label: "On the way", badge: "bg-indigo-100 text-indigo-900" },
  delivered: { label: "Delivered", badge: "bg-emerald-100 text-emerald-900" },
  cancelled: { label: "Cancelled", badge: "bg-slate-200 text-slate-700" },
};

export const PAYMENT_METHODS = {
  pay_on_delivery: "Pay on delivery",
  bank_transfer: "Bank transfer to the seller",
} as const;

export const REPORT_REASONS = [
  "Scam or fraud",
  "Fake or counterfeit product",
  "Item not as described",
  "Did not deliver",
  "Rude or abusive behaviour",
  "Prohibited or illegal item",
  "Something else",
];

export const orderDate = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
