// المشتريات (11 ديسمبر، docs/plan-2026-12-11-purchasing.md): الحسابات اللي ما بتحتاج قاعدة البيانات.
import { z } from "zod";
import { amount } from "@/features/raw/logic";

export type RequestStatus = "sent" | "seen" | "ordered" | "partly_ordered" | "declined" | "cancelled";
export type OrderStatus = "draft" | "sent" | "partly_received" | "received" | "closed" | "cancelled";

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  sent: "انبعت",
  seen: "انشاف",
  ordered: "انعمل أمر شراء",
  partly_ordered: "انعمل أمر لجزء منه",
  declined: "انرفض",
  cancelled: "انلغى",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: "مسودة",
  sent: "انبعت للمورد",
  partly_received: "وصل جزء",
  received: "وصل كله",
  closed: "انسكّر",
  cancelled: "انلغى",
};

export const OPEN_ORDER_STATUSES: readonly OrderStatus[] = ["sent", "partly_received"];

/** الأمر فات يوم وصوله وما وصل كله (today بتاريخ عمّان). */
export function isLate(o: { status: OrderStatus; expectedOn: string | null }, today: string): boolean {
  return (
    (o.status === "sent" || o.status === "partly_received") && o.expectedOn !== null && o.expectedOn < today
  );
}

export type Pack = { id: string; name: string; factor: number };

/** نواقص: تحت الحد الأدنى، أو بيكفي 3 أيام أو أقل. */
export function isShortage(m: { belowMin: boolean; daysLeft: number | null }): boolean {
  return m.belowMin || (m.daysLeft !== null && m.daysLeft <= 3);
}

/**
 * الكمية المقترحة لأمر الشراء (قرار صاحب المشروع): الحد الأدنى × 2 − الموجود − اللي بالطريق،
 * مقرّبة لفوق لتعبئة كاملة (أكبر تعبئة فعّالة)، أو بالوحدة الأساسية إذا ما في تعبئة.
 */
export function suggestOrder(
  m: { minQty: number; qty: number; onTheWay: number },
  packs: readonly Pack[],
): { unitId: string | null; qty: number; base: number } | null {
  const need = m.minQty * 2 - m.qty - m.onTheWay;
  if (!(need > 0)) return null;
  const pack = [...packs].sort((a, b) => b.factor - a.factor)[0];
  if (pack && pack.factor > 0) {
    const n = Math.ceil(need / pack.factor - 1e-9);
    return { unitId: pack.id, qty: n, base: round3(n * pack.factor) };
  }
  const qty = Math.ceil(need - 1e-9);
  return { unitId: null, qty, base: qty };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** "3 شوال (150 كيلو)" أو "12 كيلو". */
export function enteredAmount(
  entered: { qty: number; unitName: string | null },
  base: number,
  baseUnit: string,
): string {
  if (!entered.unitName) return amount(base, baseUnit);
  return `${fmt(entered.qty)} ${entered.unitName} (${amount(base, baseUnit)})`;
}

const fmt = (n: number) => String(Math.round(n * 1000) / 1000);

/** الباقي من سطر أمر بنفس تعبئته: إذا الباقي عدد كامل من التعبئة، وإلا بالوحدة الأساسية. */
export function remainingEntry(line: {
  qtyBase: number;
  received: number;
  unitId: string | null;
  factor: number;
}): { unitId: string | null; qty: number } {
  const rest = Math.max(0, round3(line.qtyBase - line.received));
  if (line.unitId && line.factor > 0) {
    const packs = rest / line.factor;
    if (Math.abs(packs - Math.round(packs)) < 1e-6) return { unitId: line.unitId, qty: Math.round(packs) };
  }
  return { unitId: null, qty: rest };
}

export interface ShareLine {
  name: string;
  qty: number;
  unitName: string | null;
  baseUnit: string;
}

/** نص جاهز للواتساب (المشاركة من الجوال، بدون خدمة خارجية). */
export function orderShareText(order: {
  number: string;
  supplierName: string;
  expectedOn: string | null;
  note: string | null;
  lines: ShareLine[];
}): string {
  const rows = order.lines.map((l) => `• ${l.name}: ${fmt(l.qty)} ${l.unitName ?? l.baseUnit}`);
  return [
    `مرحبا ${order.supplierName}،`,
    `طلبية ميكاسا ${order.number}:`,
    ...rows,
    ...(order.expectedOn ? [`التوصيل: ${order.expectedOn}`] : []),
    ...(order.note ? [`ملاحظة: ${order.note}`] : []),
    "شكراً",
  ].join("\n");
}

// ─── المدخلات ────────────────────────────────────────────────────────
const lineSchema = z.object({
  materialId: z.uuid(),
  unitId: z.uuid().nullable(),
  qty: z.number().positive("الكمية لازم تكون أكثر من صفر").max(100000),
});

export const purchaseRequestSchema = z.object({
  lines: z
    .array(
      lineSchema.extend({
        urgent: z.boolean().default(false),
        note: z.string().trim().max(200).optional(),
      }),
    )
    .min(1, "اختار مادة وحدة على الأقل")
    .max(100),
  note: z.string().trim().max(300).optional(),
});
export type PurchaseRequestInput = z.input<typeof purchaseRequestSchema>;

export const purchaseOrderSchema = z.object({
  id: z.uuid().nullable(),
  supplierName: z.string().trim().min(1, "اختار المورد").max(80),
  expectedOn: z.iso.date().nullable(),
  note: z.string().trim().max(300).optional(),
  lines: z
    .array(lineSchema.extend({ requestLineId: z.uuid().nullable().optional() }))
    .min(1, "ضيف مادة وحدة على الأقل")
    .max(100),
});
export type PurchaseOrderInput = z.input<typeof purchaseOrderSchema>;

export const reasonSchema = z.string().trim().min(3, "اكتب السبب (3 أحرف على الأقل)").max(300);

export interface SupplierStats {
  supplier: string;
  orders: number;
  // وصل كله
  complete: number;
  // انسكّر ناقص
  short: number;
  // وصل كله بيوم الوصول أو قبله (من اللي إلهم يوم وصول ووصلوا)
  onTime: number;
  timed: number;
  // لسا مفتوح وفات يومه
  late: number;
  // نسبة اللي وصل من المطلوب (0–1)
  fillRate: number;
}

/**
 * أداء الموردين من أوامرهم (بدون المسودات والملغية): كم أمر، كم وصل كامل، كم انسكّر ناقص، بوقته،
 * والمتأخر هلا، ونسبة اللي وصل من المطلوب. `lastReceiptDay` = يوم آخر استلام على الأمر (عمّان).
 */
export function supplierPerformance(
  orders: {
    supplierName: string;
    status: OrderStatus;
    expectedOn: string | null;
    lastReceiptDay: string | null;
    lines: { qtyBase: number; received: number }[];
  }[],
  today: string,
): SupplierStats[] {
  const by = new Map<string, SupplierStats & { ordered: number; got: number }>();
  for (const o of orders) {
    if (o.status === "draft" || o.status === "cancelled") continue;
    const s = by.get(o.supplierName) ?? {
      supplier: o.supplierName,
      orders: 0,
      complete: 0,
      short: 0,
      onTime: 0,
      timed: 0,
      late: 0,
      fillRate: 0,
      ordered: 0,
      got: 0,
    };
    s.orders += 1;
    if (o.status === "received") s.complete += 1;
    if (o.status === "closed") s.short += 1;
    if (isLate(o, today)) s.late += 1;
    if (o.status === "received" && o.expectedOn && o.lastReceiptDay) {
      s.timed += 1;
      if (o.lastReceiptDay <= o.expectedOn) s.onTime += 1;
    }
    for (const l of o.lines) {
      s.ordered += l.qtyBase;
      s.got += Math.min(l.received, l.qtyBase);
    }
    by.set(o.supplierName, s);
  }
  return [...by.values()]
    .map(({ ordered, got, ...s }) => ({ ...s, fillRate: ordered > 0 ? got / ordered : 0 }))
    .sort((a, b) => b.orders - a.orders || a.supplier.localeCompare(b.supplier, "ar"));
}

/** آخر يوم وصل فيه شي على الأمر (يوم عمّان). */
export function lastReceiptDays(
  orders: { id: string; receipts: { at: string }[] }[],
  dayOf: (at: string) => string,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const o of orders) {
    for (const r of o.receipts) {
      const day = dayOf(r.at);
      if (!out.has(o.id) || out.get(o.id)! < day) out.set(o.id, day);
    }
  }
  return out;
}

