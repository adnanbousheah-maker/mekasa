import { ORDER_STATUS_LABELS, type OrderStatus } from "../logic";

const TONE: Record<OrderStatus, string> = {
  draft: "bg-quiet text-muted",
  sent: "bg-info-soft text-info-text",
  partly_received: "bg-warn-soft text-warn-text",
  received: "bg-ok-soft text-ok-text",
  closed: "bg-quiet text-muted",
  cancelled: "bg-quiet text-muted",
};

export function OrderStatusBadge({ status, late }: { status: OrderStatus; late?: boolean }) {
  if (late) {
    return (
      <span className="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-bold text-danger-text">
        ما وصل لهلا
      </span>
    );
  }
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${TONE[status]}`}>
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}
