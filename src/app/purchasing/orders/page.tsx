import Link from "next/link";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { ExportButton } from "@/features/admin/components/AdminBits";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requirePurchasing } from "@/features/auth/session";
import { OrderStatusBadge } from "@/features/purchasing/components/OrderBits";
import { isLate, OPEN_ORDER_STATUSES, type OrderStatus } from "@/features/purchasing/logic";
import { listPurchaseOrders } from "@/features/purchasing/queries";
import { businessDate, formatLongDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

const VIEWS = {
  open: { label: "المفتوحة", statuses: OPEN_ORDER_STATUSES },
  draft: { label: "المسودات", statuses: ["draft"] as const },
  done: { label: "خلصت", statuses: ["received", "closed", "cancelled"] as const },
} satisfies Record<string, { label: string; statuses: readonly OrderStatus[] }>;
type View = keyof typeof VIEWS;

// أوامر الشراء: المفتوحة (والمتأخرة فوق)، المسودات، واللي خلصت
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
  const view: View = params.status === "draft" || params.status === "done" ? params.status : "open";
  const lateOnly = view === "open" && params.late === "1";
  const today = businessDate(new Date());
  const orders = await listPurchaseOrders({ statuses: VIEWS[view].statuses, limit: 80 });
  const shown = (lateOnly ? orders.filter((o) => isLate(o, today)) : orders).sort(
    (a, b) => Number(isLate(b, today)) - Number(isLate(a, today)),
  );
  return (
    <StaffScreen>
      <ScreenHeader
        title="أوامر الشراء"
        subtitle={lateOnly ? "المتأخرة بس" : VIEWS[view].label}
        backHref="/purchasing"
      />
      <nav aria-label="الحالة" className="grid grid-cols-3 gap-2">
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <Link
            key={v}
            href={v === "open" ? "/purchasing/orders" : `/purchasing/orders?status=${v}`}
            aria-current={view === v && !lateOnly ? "page" : undefined}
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
        + أمر شراء جديد
      </Link>
      {shown.length === 0 && <p className="text-center text-muted">ما في أوامر هون.</p>}
      <ul className="flex flex-col gap-2.5">
        {shown.map((o) => {
          const late = isLate(o, today);
          const done = o.lines.filter((l) => l.received >= l.qtyBase).length;
          return (
            <li key={o.id}>
              <Link
                href={`/purchasing/orders/${o.id}`}
                className={`flex flex-col gap-1.5 rounded-2xl border bg-surface p-4 ${late ? "border-s-4 border-danger-line border-s-danger" : "border-line"}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <b className="text-[16px]">
                    {o.number} · {o.supplierName}
                  </b>
                  <OrderStatusBadge status={o.status} late={late} />
                </span>
                <span className="text-sm text-muted">
                  {o.lines.length === 1 ? "مادة وحدة" : `${o.lines.length} مواد`}
                  {o.status === "partly_received" ? ` · وصل ${done} من ${o.lines.length}` : ""}
                  {o.expectedOn ? ` · بيوصل ${formatLongDate(o.expectedOn)}` : ""}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </StaffScreen>
  );
}
