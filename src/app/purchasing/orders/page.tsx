import Link from "next/link";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { ExportButton } from "@/features/admin/components/AdminBits";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requirePurchasing } from "@/features/auth/session";
import { OrderStatusBadge } from "@/features/purchasing/components/OrderBits";
import { isWaitingTooLong, money, OPEN_ORDER_STATUSES, purchaseTotal, type OrderStatus } from "@/features/purchasing/logic";
import { listPurchaseOrders } from "@/features/purchasing/queries";
import { businessDate, formatLongDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

const VIEWS = {
  open: { label: "بانتظار الاستلام", statuses: OPEN_ORDER_STATUSES },
  done: { label: "وصلت", statuses: ["received", "closed", "cancelled"] as const },
} satisfies Record<string, { label: string; statuses: readonly OrderStatus[] }>;
type View = keyof typeof VIEWS;

// المشتريات: اللي بانتظار الاستلام (والأقدم من يومين فوق)، واللي وصلت
export default function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

async function Orders({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  await requirePurchasing();
  const view: View = params.status === "done" ? "done" : "open";
  const today = businessDate(new Date());
  const orders = await listPurchaseOrders({ statuses: VIEWS[view].statuses, limit: 80 });
  const shown = orders.sort(
    (a, b) => Number(isWaitingTooLong(b, today)) - Number(isWaitingTooLong(a, today)),
  );
  return (
    <StaffScreen>
      <ScreenHeader
        title="المشتريات"
        subtitle={VIEWS[view].label}
        backHref="/purchasing"
      />
      <nav aria-label="الحالة" className="grid grid-cols-2 gap-2">
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <Link
            key={v}
            href={v === "open" ? "/purchasing/orders" : `/purchasing/orders?status=${v}`}
            aria-current={view === v ? "page" : undefined}
            className={`flex h-11 items-center justify-center rounded-xl text-sm ${view === v ? "bg-ink font-semibold text-white" : "border border-line-strong bg-surface"}`}
          >
            {VIEWS[v].label}
          </Link>
        ))}
      </nav>
      <div className="self-start">
        <ExportButton href="/purchasing/export/orders" />
      </div>
      <Link
        href="/purchasing/orders/new"
        className="flex h-12 items-center justify-center rounded-xl border-2 border-dashed border-line-strong font-semibold"
      >
        + سجّل شراء
      </Link>
      {shown.length === 0 && <p className="text-center text-muted">ما في شي هون.</p>}
      <ul className="flex flex-col gap-2.5">
        {shown.map((o) => {
          const late = isWaitingTooLong(o, today);
          const total = purchaseTotal(o.lines);
          const done = o.lines.filter((l) => l.received >= l.qtyBase).length;
          return (
            <li key={o.id}>
              <Link
                href={`/purchasing/orders/${o.id}`}
                className={`flex flex-col gap-1.5 rounded-2xl border bg-surface p-4 ${late ? "border-s-4 border-danger-line border-s-danger" : "border-line"}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <b className="text-[16px]">
                    {o.boughtOn ? formatLongDate(o.boughtOn) : o.number}
                    {total > 0 ? ` · ${money(total)}` : ""}
                  </b>
                  <OrderStatusBadge status={o.status} late={late} />
                </span>
                <span className="text-sm text-muted">
                  {o.createdBy} · {o.lines.map((l) => l.materialName).join("، ")}
                  {o.status === "partly_received" ? ` · وصل ${done} من ${o.lines.length}` : ""}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </StaffScreen>
  );
}
