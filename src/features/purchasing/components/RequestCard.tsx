import type { ReactNode } from "react";
import { formatDateTime } from "@/lib/time";
import { enteredAmount, REQUEST_STATUS_LABELS, type RequestStatus } from "../logic";
import type { PurchaseRequestDoc } from "../queries";

const TONE: Record<RequestStatus, string> = {
  sent: "bg-warn-soft text-warn-text",
  seen: "bg-info-soft text-info-text",
  ordered: "bg-ok-soft text-ok-text",
  partly_ordered: "bg-info-soft text-info-text",
  declined: "bg-danger-soft text-danger-text",
  cancelled: "bg-quiet text-muted",
};

function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${TONE[status]}`}>
      {REQUEST_STATUS_LABELS[status]}
    </span>
  );
}

/** كرت طلب شراء من المستودع: المواد والكميات والحالة (لعمر وللمشتريات). */
export function RequestCard({ request: r, actions }: { request: PurchaseRequestDoc; actions?: ReactNode }) {
  return (
    <article
      aria-label={`طلب شراء ${formatDateTime(new Date(r.requestedAt))}`}
      className={`flex flex-col gap-2.5 rounded-2xl border bg-surface p-4 ${r.urgent && (r.status === "sent" || r.status === "seen") ? "border-s-4 border-danger-line border-s-danger" : "border-line"}`}
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="text-[15px] font-bold">{formatDateTime(new Date(r.requestedAt))}</span>
        <span className="text-sm text-muted">{r.requestedBy}</span>
        {r.urgent && <span className="text-xs font-bold text-danger-text">⚠️ فيه عاجل</span>}
        <span className="ms-auto">
          <RequestStatusBadge status={r.status} />
        </span>
      </header>
      <ul className="flex flex-col divide-y divide-line-soft rounded-xl bg-quiet px-3">
        {r.lines.map((l) => (
          <li key={l.id} className="flex flex-col gap-0.5 py-2 text-sm">
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">
                {l.urgent && <span className="text-danger-text">⚠️ </span>}
                {l.materialName}
              </span>
              <span className="text-end tabular-nums">
                {enteredAmount({ qty: l.enteredQty, unitName: l.unitName }, l.qtyBase, l.baseUnit)}
              </span>
            </span>
            {(l.orderNumbers.length > 0 || l.note) && (
              <span className="text-xs text-muted">
                {l.orderNumbers.length > 0 ? `على ${l.orderNumbers.join("، ")}` : ""}
                {l.orderNumbers.length > 0 && l.note ? " · " : ""}
                {l.note ?? ""}
              </span>
            )}
          </li>
        ))}
      </ul>
      {r.note && <p className="text-sm">📝 {r.note}</p>}
      {r.status === "declined" && r.decisionNote && (
        <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger-text">
          السبب: {r.decisionNote}
          {r.decidedBy ? ` · ${r.decidedBy}` : ""}
        </p>
      )}
      {r.seenAt && r.status !== "declined" && (
        <p className="text-xs text-muted">
          انشاف {formatDateTime(new Date(r.seenAt))}
          {r.seenBy ? ` · ${r.seenBy}` : ""}
        </p>
      )}
      {actions}
    </article>
  );
}
