export type OrderStatus =
  | "pending"
  | "confirmed"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export const ORDER_STATUS: Record<OrderStatus, { label: string; badge: string; dot: string }> = {
  pending: { label: "Waiting for seller", badge: "bg-gold-100 text-amber-900", dot: "bg-gold-500" },
  confirmed: { label: "Confirmed", badge: "bg-sky-50 text-sky-800", dot: "bg-sky-500" },
  out_for_delivery: { label: "On the way", badge: "bg-violet-50 text-violet-800", dot: "bg-violet-500" },
  delivered: { label: "Delivered", badge: "bg-brand-50 text-brand-800", dot: "bg-brand-500" },
  cancelled: { label: "Cancelled", badge: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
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
