import { canPurchase, canReadAll, getCurrentStaff } from "@/features/auth/session";
import { addDays } from "@/features/reports/format";
import { ORDER_STATUS_LABELS, lineTotal } from "@/features/purchasing/logic";
import { listPurchaseOrders } from "@/features/purchasing/queries";
import { buildWorkbook, excelResponse, sheet } from "@/lib/excel";
import { businessDate, formatDateTime } from "@/lib/time";

// تصدير Excel للمشتريات: /purchasing/export/orders (آخر 90 يوم، سطر لكل مادة)
export async function GET(_request: Request, { params }: { params: Promise<{ report: string }> }) {
  const staff = await getCurrentStaff();
  if (!staff || !(canPurchase(staff) || canReadAll(staff))) return new Response("forbidden", { status: 403 });
  const { report } = await params;
  if (report !== "orders") return new Response("not found", { status: 404 });
  const today = businessDate(new Date());
  const since = `${addDays(today, -90)}T00:00:00+03:00`;
  const orders = await listPurchaseOrders({ since, limit: 1000 });
  const rows = orders.flatMap((o) => o.lines.map((l) => ({ o, l })));
  const book = await buildWorkbook([
    sheet({
      name: "المشتريات",
      rows,
      columns: [
        { header: "رقم", value: (r) => r.o.number, width: 10 },
        { header: "يوم الشراء", value: (r) => r.o.boughtOn ?? "", width: 12 },
        { header: "مين اشترى", value: (r) => r.o.createdBy, width: 16 },
        { header: "انسجّل", value: (r) => formatDateTime(new Date(r.o.createdAt)), width: 24 },
        { header: "الحالة", value: (r) => ORDER_STATUS_LABELS[r.o.status], width: 14 },
        { header: "المادة", value: (r) => r.l.materialName, width: 26 },
        { header: "الكمية", value: (r) => r.l.enteredQty, width: 10 },
        { header: "التعبئة", value: (r) => r.l.unitName ?? r.l.baseUnit, width: 12 },
        { header: "سعر التعبئة", value: (r) => r.l.unitPrice ?? "", width: 12 },
        { header: "المجموع", value: (r) => lineTotal(r.l) ?? "", width: 12 },
        { header: "بالوحدة الأساسية", value: (r) => r.l.qtyBase, width: 14 },
        { header: "الوحدة", value: (r) => r.l.baseUnit, width: 10 },
        { header: "وصل", value: (r) => r.l.received, width: 10 },
        { header: "الباقي", value: (r) => Math.max(0, r.l.qtyBase - r.l.received), width: 10 },
        { header: "سبب السكّر", value: (r) => r.o.closedReason ?? "", width: 24 },
      ],
    }),
  ]);
  return excelResponse(book, `mekasa-purchases-${today}`);
}
