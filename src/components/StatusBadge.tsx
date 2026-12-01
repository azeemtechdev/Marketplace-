import { ORDER_STATUS, type OrderStatus } from "@/lib/orders";

export function StatusBadge({ status }: { status: OrderStatus }) {
  const info = ORDER_STATUS[status];
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${info.badge}`}>
      {info.label}
    </span>
  );
}
