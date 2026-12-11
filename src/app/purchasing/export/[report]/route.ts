import { canPurchase, canReadAll, getCurrentStaff } from "@/features/auth/session";
import { addDays } from "@/features/reports/format";
import {
  lastReceiptDays,
  ORDER_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
  supplierPerformance,
} from "@/features/purchasing/logic";
import { listPurchaseOrders, listPurchaseRequests } from "@/features/purchasing/queries";
import { buildWorkbook, excelResponse, sheet } from "@/lib/excel";
import { businessDate, formatDateTime } from "@/lib/time";

// تصدير Excel للمشتريات: /purchasing/export/{orders|requests|suppliers} (آخر 90 يوم)
export async function GET(_request: Request, { params }: { params: Promise<{ report: string }> }) {
  const staff = await getCurrentStaff();
  if (!staff || !(canPurchase(staff) || canReadAll(staff))) return new Response("forbidden", { status: 403 });
  const { report } = await params;
  const today = businessDate(new Date());
  const since = `${addDays(today, -90)}T00:00:00+03:00`;

  if (report === "orders" || report === "suppliers") {
    const orders = await listPurchaseOrders({ since, limit: 1000, withReceipts: report === "suppliers" });
    if (report === "orders") {
      const rows = orders.flatMap((o) => o.lines.map((l) => ({ o, l })));
      const book = await buildWorkbook([
        sheet({
          name: "أوامر الشراء",
          rows,
          columns: [
            { header: "رقم الأمر", value: (r) => r.o.number, width: 12 },
            { header: "المورد", value: (r) => r.o.supplierName, width: 22 },
            { header: "الحالة", value: (r) => ORDER_STATUS_LABELS[r.o.status], width: 14 },
            { header: "انعمل", value: (r) => formatDateTime(new Date(r.o.createdAt)), width: 24 },
            { header: "مين", value: (r) => r.o.createdBy, width: 16 },
            { header: "بيوصل", value: (r) => r.o.expectedOn ?? "", width: 12 },
            { header: "المادة", value: (r) => r.l.materialName, width: 26 },
            { header: "الوحدة", value: (r) => r.l.baseUnit, width: 10 },
            { header: "المطلوب", value: (r) => r.l.qtyBase, width: 10 },
            { header: "وصل", value: (r) => r.l.received, width: 10 },
            { header: "الباقي", value: (r) => Math.max(0, r.l.qtyBase - r.l.received), width: 10 },
            { header: "سبب السكّر", value: (r) => r.o.closedReason ?? "", width: 24 },
          ],
        }),
      ]);
      return excelResponse(book, `mekasa-purchase-orders-${today}`);
    }
    const lastDay = lastReceiptDays(orders, (at) => businessDate(new Date(at)));
    const stats = supplierPerformance(
      orders.map((o) => ({ ...o, lastReceiptDay: lastDay.get(o.id) ?? null })),
      today,
    );
    const book = await buildWorkbook([
      sheet({
        name: "الموردين",
        rows: stats,
        columns: [
          { header: "المورد", value: (s) => s.supplier, width: 24 },
          { header: "أوامر", value: (s) => s.orders, width: 8 },
          { header: "وصلت كاملة", value: (s) => s.complete, width: 12 },
          { header: "انسكّرت ناقصة", value: (s) => s.short, width: 14 },
          { header: "بوقتها", value: (s) => (s.timed ? `${s.onTime} من ${s.timed}` : ""), width: 12 },
          { header: "متأخرة هلا", value: (s) => s.late, width: 12 },
          { header: "نسبة اللي وصل", value: (s) => `${Math.round(s.fillRate * 100)}%`, width: 14 },
        ],
      }),
    ]);
    return excelResponse(book, `mekasa-suppliers-${today}`);
  }

  if (report === "requests") {
    const requests = await listPurchaseRequests({ limit: 500 });
    const rows = requests
      .filter((r) => r.requestedAt >= since)
      .flatMap((r) => r.lines.map((l) => ({ r, l })));
    const book = await buildWorkbook([
      sheet({
        name: "طلبات المستودع",
        rows,
        columns: [
          { header: "انطلب", value: (x) => formatDateTime(new Date(x.r.requestedAt)), width: 24 },
          { header: "مين", value: (x) => x.r.requestedBy, width: 16 },
          { header: "الحالة", value: (x) => REQUEST_STATUS_LABELS[x.r.status], width: 14 },
          { header: "المادة", value: (x) => x.l.materialName, width: 26 },
          { header: "الكمية", value: (x) => x.l.qtyBase, width: 10 },
          { header: "الوحدة", value: (x) => x.l.baseUnit, width: 10 },
          { header: "عاجل", value: (x) => (x.l.urgent ? "عاجل" : ""), width: 8 },
          { header: "الموجود وقت الطلب", value: (x) => x.l.stockAtRequest ?? "", width: 16 },
          { header: "أوامر الشراء", value: (x) => x.l.orderNumbers.join("، "), width: 16 },
          { header: "ملاحظة", value: (x) => x.l.note ?? x.r.note ?? "", width: 24 },
          { header: "الرد", value: (x) => x.r.decisionNote ?? "", width: 24 },
        ],
      }),
    ]);
    return excelResponse(book, `mekasa-purchase-requests-${today}`);
  }

  return new Response("not found", { status: 404 });
}
