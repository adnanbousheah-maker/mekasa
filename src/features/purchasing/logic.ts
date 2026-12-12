// المشتريات (12 ديسمبر، مبسّطة): المشتريات بيسجّل شو اشترى بالسعر، وأمين المستودع بيستلم عليه.
import { z } from "zod";
import { amount } from "@/features/raw/logic";

export type OrderStatus = "draft" | "sent" | "partly_received" | "received" | "closed" | "cancelled";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  draft: "مسودة",
  sent: "بانتظار الاستلام",
  partly_received: "وصل جزء",
  received: "وصل كله",
  closed: "انسكّر",
  cancelled: "انلغى",
};

export const OPEN_ORDER_STATUSES: readonly OrderStatus[] = ["sent", "partly_received"];

export type Pack = { id: string; name: string; factor: number };

/** نواقص: تحت الحد الأدنى، أو بيكفي 3 أيام أو أقل. */
export function isShortage(m: { belowMin: boolean; daysLeft: number | null }): boolean {
  return m.belowMin || (m.daysLeft !== null && m.daysLeft <= 3);
}

/**
 * الكمية المقترحة للشراء: الحد الأدنى × 2 − الموجود − اللي بالطريق، مقرّبة لفوق لتعبئة كاملة
 * (أكبر تعبئة فعّالة)، أو بالوحدة الأساسية إذا ما في تعبئة.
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

/** "12.500 د.أ" (الدينار بثلاث خانات). */
export function money(n: number): string {
  return `${n.toFixed(3)} د.أ`;
}

/** سعر السطر = الكمية اللي انكتبت × سعر الوحدة. */
export function lineTotal(l: { enteredQty: number; unitPrice: number | null }): number | null {
  return l.unitPrice === null ? null : round3(l.enteredQty * l.unitPrice);
}

/** مجموع الشراء (الأسطر اللي إلها سعر). */
export function purchaseTotal(lines: { enteredQty: number; unitPrice: number | null }[]): number {
  return round3(lines.reduce((sum, l) => sum + (lineTotal(l) ?? 0), 0));
}

/** الباقي من سطر بنفس تعبئته: إذا الباقي عدد كامل من التعبئة، وإلا بالوحدة الأساسية. */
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

/** اشترى من يومين أو أكثر وما وصل كله (today بتاريخ عمّان). */
export function isWaitingTooLong(
  o: { status: OrderStatus; boughtOn: string | null },
  today: string,
  days = 2,
): boolean {
  if (o.status !== "sent" && o.status !== "partly_received") return false;
  if (!o.boughtOn) return false;
  const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
  return o.boughtOn <= cutoff;
}

// ─── المدخلات ────────────────────────────────────────────────────────
export const purchaseSchema = z.object({
  boughtOn: z.iso.date("اختار يوم الشراء"),
  note: z.string().trim().max(300).optional(),
  lines: z
    .array(
      z.object({
        materialId: z.uuid(),
        unitId: z.uuid().nullable(),
        qty: z.number().positive("الكمية لازم تكون أكثر من صفر").max(100000),
        unitPrice: z.number().positive("اكتب سعر كل مادة").max(100000),
      }),
    )
    .min(1, "ضيف مادة وحدة على الأقل")
    .max(100)
    .refine((ls) => new Set(ls.map((l) => l.materialId)).size === ls.length, "نفس المادة مكررة"),
});
export type PurchaseInput = z.input<typeof purchaseSchema>;

export const reasonSchema = z.string().trim().min(3, "اكتب السبب (3 أحرف على الأقل)").max(300);
