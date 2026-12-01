import { ORDER_STATUS, type OrderStatus } from "@/lib/orders";

export function StatusBadge({ status }: { status: OrderStatus }) {
  const info = ORDER_STATUS[status];
  return (
    <span className={`chip ${info.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${info.dot}`} aria-hidden />
      {info.label}
    </span>
  );
}
