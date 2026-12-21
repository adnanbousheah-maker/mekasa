import { z } from "zod";

/** "38 كيلو"، "12.5 لتر": بدون أصفار زايدة. */
export function amount(n: number, unit: string): string {
  const rounded = Math.round(n * 1000) / 1000;
  return `${Number.isInteger(rounded) ? rounded : rounded.toString()} ${unit}`;
}

/** التعبئة اللي الفروع بتطلب فيها المادة (مثلاً كرتونة = 12 لتر)، أو null = الوحدة الأساسية. */
export type OrderUnit = { name: string; factor: number } | null;

/** "4 كرتونة (48 لتر)" إذا الكمية عدد كامل من التعبئة، وإلا بالوحدة الأساسية لحالها. */
export function packAmount(qtyBase: number, baseUnit: string, unit: OrderUnit): string {
  if (!unit || unit.factor <= 0) return amount(qtyBase, baseUnit);
  const packs = qtyBase / unit.factor;
  if (Math.abs(packs - Math.round(packs)) > 1e-9) return amount(qtyBase, baseUnit);
  return `${Math.round(packs)} ${unit.name} (${amount(qtyBase, baseUnit)})`;
}

/** "بيكفي 5 أيام"، "يومين"، "أقل من يوم"، أو null إذا ما في صرف. */
export function daysLeftLabel(days: number | null): string | null {
  if (days === null) return null;
  if (days < 1) return "أقل من يوم";
  if (days === 1) return "يوم";
  if (days === 2) return "يومين";
  return days <= 10 ? `${days} أيام` : `${days} يوم`;
}

export function daysTone(days: number | null): "danger" | "warn" | "ok" | null {
  if (days === null) return null;
  if (days <= 2) return "danger";
  if (days <= 4) return "warn";
  return "ok";
}

const positive = z.number().positive("الكمية لازم تكون أكثر من صفر").max(1_000_000);

export const rawMoveSchema = z.object({
  materialId: z.uuid("اختار المادة"),
  kind: z.enum(["receipt", "issue"]),
  qty: positive,
  unitId: z.uuid().nullable().default(null),
  supplierName: z.string().trim().max(80).default(""),
  invoicePhotoPath: z.string().min(1).max(300).nullable().default(null),
});

/** استلام من مورد: كذا مادة بمرة وحدة، نفس المورد والفاتورة (اجتماع 20 نوفمبر). */
export const rawReceiptSchema = z.object({
  lines: z
    .array(
      z.object({
        materialId: z.uuid("اختار المادة"),
        unitId: z.uuid().nullable().default(null),
        qty: positive,
      }),
    )
    .min(1, "ضيف مادة وحدة على الأقل")
    .max(100),
  supplierName: z.string().trim().max(80).default(""),
  invoicePhotoPath: z.string().min(1).max(300).nullable().default(null),
  // استلام على أمر شراء (11 ديسمبر)، و"وصل أكثر من المطلوب، أكيد؟"
  purchaseOrderId: z.uuid().nullable().default(null),
  confirmOver: z.boolean().default(false),
});
export type RawReceiptInput = z.input<typeof rawReceiptSchema>;

export const rawCountSchema = z.object({
  startedAt: z.iso.datetime({ offset: true }),
  // 7 ديسمبر: انستلمت مواد وهو بيجرد والعامل قال إنه عدّها، فالجرد بينحسب على وقت التأكيد
  countAtSubmit: z.boolean().default(false),
  lines: z
    .array(
      z.object({
        materialId: z.uuid(),
        unitId: z.uuid().nullable().default(null),
        qty: z.number().min(0).max(1_000_000),
      }),
    )
    .min(1, "اكتب كمية مادة وحدة على الأقل")
    // المادة ممكن تنكتب بأكثر من تعبئة (كيس + كرتونة + كيلو)، فأكثر من سطر لنفس المادة
    .max(800),
});

export const newMaterialSchema = z.object({
  name: z.string().trim().min(1, "اكتب اسم المادة").max(80, "الاسم طويل كثير"),
  baseUnit: z.string().trim().min(1, "اكتب الوحدة (كيلو، لتر، حبة…)").max(20),
  minQty: z.number().min(0).max(1_000_000).default(0),
  unitName: z.string().trim().max(20).default(""),
  unitFactor: z.number().positive().max(100_000).nullable().default(null),
});

export type RawCountInput = z.input<typeof rawCountSchema>;
export type NewMaterialInput = z.input<typeof newMaterialSchema>;

/** المواد بالترتيب، والمواد اللي إلها نفس المجموعة بتنحط مع بعض بنفس الكرت (بمكان أول وحدة منهم). */
export function groupMaterials<T extends { id: string; countGroup: string | null }>(materials: T[]): T[][] {
  const groups: T[][] = [];
  const byGroup = new Map<string, T[]>();
  for (const m of materials) {
    if (!m.countGroup) {
      groups.push([m]);
      continue;
    }
    const existing = byGroup.get(m.countGroup);
    if (existing) existing.push(m);
    else {
      const group = [m];
      byGroup.set(m.countGroup, group);
      groups.push(group);
    }
  }
  return groups;
}

/** "قواعد كيك كبير" بمجموعة "قواعد كيك" بتنكتب "كبير" جوا الكرت. */
export function shortName(name: string, group: string | null): string {
  if (!group || !name.startsWith(group)) return name;
  return name.slice(group.length).trim() || name;
}

/** قيمة الموجود بالدينار (السالب ما إله قيمة). null إذا ما في سعر. */
export function stockValue(qty: number, perBase: number | null | undefined): number | null {
  if (perBase === null || perBase === undefined) return null;
  return Math.round(Math.max(qty, 0) * perBase * 100) / 100;
}

/** "24.5 د" / "1,250 د" */
export function formatJod(value: number): string {
  return `${value.toLocaleString("en-US", { maximumFractionDigits: value >= 100 ? 0 : value >= 1 ? 2 : 3 })} د`;
}
