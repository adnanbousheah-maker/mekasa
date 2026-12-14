import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { canPurchase, requirePurchasing } from "@/features/auth/session";
import { OrderActions } from "@/features/purchasing/components/OrderActions";
import { OrderStatusBadge } from "@/features/purchasing/components/OrderBits";
import {
  enteredAmount,
  isWaitingTooLong,
  lineTotal,
  money,
  purchaseTotal,
} from "@/features/purchasing/logic";
import { getPurchaseOrder } from "@/features/purchasing/queries";
import { amount } from "@/features/raw/logic";
import { businessDate, formatDateTime, formatLongDate } from "@/lib/time";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// شراء: شو انشرى وبقديش، وشو وصل للمستودع وإيمتى
export default function OrderPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Order params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Order({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const staff = await requirePurchasing();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const order = await getPurchaseOrder(id);
  if (!order) notFound();
  const late = isWaitingTooLong(order, businessDate(new Date()));
  const total = purchaseTotal(order.lines);
  const tracked = order.status !== "draft" && order.status !== "cancelled";

  return (
    <StaffScreen>
      <ScreenHeader
        title={`شراء ${order.number}`}
        subtitle={order.boughtOn ? formatLongDate(order.boughtOn) : undefined}
        backHref="/purchasing/orders"
      />
      {query.saved === "1" && (
        <div
          role="status"
          className="rounded-xl border border-ok bg-ok-soft px-4 py-3 text-[15px] font-semibold text-ok-text"
        >
          انسجّل الشراء. أمين المستودع وصله إشعار يستلم لما توصل البضاعة.
        </div>
      )}
      <section className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface p-4 text-sm">
        <span className="flex items-center justify-between gap-2">
          <b className="text-[17px]">{total > 0 ? money(total) : order.number}</b>
          <OrderStatusBadge status={order.status} late={late} />
        </span>
        {order.boughtOn && (
          <span className={late ? "font-semibold text-danger-text" : "text-muted"}>
            اشترى {order.createdBy} {formatLongDate(order.boughtOn)}
            {late ? " · لسا ما وصل كله" : ""}
          </span>
        )}
        <span className="text-muted">انسجّل {formatDateTime(new Date(order.createdAt))}</span>
        {order.note && <span>📝 {order.note}</span>}
        {order.closedReason && (
          <span className="rounded-xl bg-quiet px-3 py-2">
            {order.status === "closed" ? "انسكّر" : "انلغى"}: {order.closedReason}
          </span>
        )}
      </section>

      <section aria-label="المواد" className="flex flex-col gap-2">
        <h2 className="text-[17px] font-bold">المواد</h2>
        <ul className="flex flex-col gap-2">
          {order.lines.map((l) => {
            const rest = Math.max(0, Math.round((l.qtyBase - l.received) * 1000) / 1000);
            const done = tracked && rest === 0;
            return (
              <li
                key={l.id}
                aria-label={l.materialName}
                className={`flex flex-col gap-1 rounded-xl border bg-surface p-3 text-sm ${done ? "border-ok" : "border-line"}`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <b className="text-[15px]">{l.materialName}</b>
                  <span className="text-end tabular-nums">
                    {enteredAmount({ qty: l.enteredQty, unitName: l.unitName }, l.qtyBase, l.baseUnit)}
                  </span>
                </span>
                {l.unitPrice !== null && (
                  <span className="text-muted tabular-nums">
                    {money(l.unitPrice)} لل{l.unitName ?? l.baseUnit} · {money(lineTotal(l)!)}
                  </span>
                )}
                {tracked && (
                  <span className="flex flex-wrap gap-1.5 text-xs">
                    <span className="rounded-full bg-ok-soft px-2.5 py-1 font-semibold text-ok-text">
                      وصل {amount(l.received, l.baseUnit)}
                    </span>
                    {rest > 0 && (
                      <span
                        className={`rounded-full px-2.5 py-1 font-semibold ${order.status === "closed" ? "bg-quiet text-muted" : "bg-warn-soft text-warn-text"}`}
                      >
                        {order.status === "closed" ? "ما وصل" : "باقي"} {amount(rest, l.baseUnit)}
                      </span>
                    )}
                    {l.received > l.qtyBase && (
                      <span className="rounded-full bg-info-soft px-2.5 py-1 font-semibold text-info-text">
                        زيادة {amount(l.received - l.qtyBase, l.baseUnit)}
                      </span>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {order.receipts.length > 0 && (
        <section
          aria-label="الاستلامات"
          className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4"
        >
          <h2 className="text-[15px] font-bold">شو استلم المستودع</h2>
          <ul className="flex flex-col">
            {order.receipts.map((r) => (
              <li
                key={r.id}
                className="flex justify-between gap-2 border-b border-line-soft py-1.5 text-sm last:border-b-0"
              >
                <span>
                  {r.materialName} · <span className="text-muted">{r.by}</span>
                </span>
                <span className="text-end tabular-nums">
                  {amount(r.qtyBase, r.baseUnit)} · {formatDateTime(new Date(r.at))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {canPurchase(staff) && (
        <OrderActions id={order.id} status={order.status} hasReceipts={order.receipts.length > 0} />
      )}
    </StaffScreen>
  );
}
