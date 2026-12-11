import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { ExportButton } from "@/features/admin/components/AdminBits";
import { requirePurchasing } from "@/features/auth/session";
import { lastReceiptDays, supplierPerformance } from "@/features/purchasing/logic";
import { listPurchaseOrders } from "@/features/purchasing/queries";
import { addDays } from "@/features/reports/format";
import { businessDate } from "@/lib/time";

// أداء الموردين بآخر 90 يوم: كم أمر، كم وصل كامل وبوقته، والمتأخر هلا
export default function SuppliersPage() {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Suppliers />
    </Suspense>
  );
}

async function Suppliers() {
  await requirePurchasing();
  const today = businessDate(new Date());
  const orders = await listPurchaseOrders({
    since: `${addDays(today, -90)}T00:00:00+03:00`,
    limit: 1000,
    withReceipts: true,
  });
  const lastDay = lastReceiptDays(orders, (at) => businessDate(new Date(at)));
  const stats = supplierPerformance(
    orders.map((o) => ({ ...o, lastReceiptDay: lastDay.get(o.id) ?? null })),
    today,
  );
  return (
    <StaffScreen>
      <ScreenHeader title="الموردين" subtitle="آخر 90 يوم" backHref="/purchasing" />
      <div className="self-start">
        <ExportButton href="/purchasing/export/suppliers" />
      </div>
      {stats.length === 0 && <p className="text-center text-muted">لسا ما في أوامر شراء انبعتت.</p>}
      <ul className="flex flex-col gap-2.5">
        {stats.map((s) => (
          <li key={s.supplier} className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface p-4">
            <span className="flex items-center justify-between gap-2">
              <b className="text-[16px]">{s.supplier}</b>
              <span className="text-sm text-muted">{s.orders === 1 ? "أمر واحد" : `${s.orders} أوامر`}</span>
            </span>
            <span className="text-sm">
              وصل {Math.round(s.fillRate * 100)}% من المطلوب · كاملة {s.complete}
              {s.short > 0 ? ` · انسكّرت ناقصة ${s.short}` : ""}
            </span>
            {s.timed > 0 && (
              <span className="text-sm text-muted">
                بوقتها {s.onTime} من {s.timed}
              </span>
            )}
            {s.late > 0 && <span className="text-sm font-semibold text-danger">متأخرة هلا: {s.late}</span>}
          </li>
        ))}
      </ul>
    </StaffScreen>
  );
}
