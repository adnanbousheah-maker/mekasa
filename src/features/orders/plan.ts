import { businessDate, requestDay } from "@/lib/time";
import type { DayLine, DayProduct } from "./day-summary";
import { fairAllocate, type BatchStock } from "./logic";

// خطة الإنتاج اليومي (27 ديسمبر، معادلة صاحب المشروع):
// إنتاج اليوم = الحد الأدنى بالمصنع + نواقص طلبية اليوم.
// يوم المصنع: طلبات الليل بتطلع الصبح من الموجود، والناقص بينعمل بالنهار وبيطلع بعد الظهر.

/** بعد 8 المسا الخطة بتصير لبكرا: طلبات الليل بتطلع الصبح اللي بعده. */
const PLAN_ROLLOVER_HOURS = 4;

/** يوم الخطة لطلب انبعت بهالوقت (نفس الحساب بـ home_summary). */
export function planDay(at: Date): string {
  return businessDate(new Date(at.getTime() + PLAN_ROLLOVER_HOURS * 3_600_000));
}

/** كل اللي طلع خلال 3 ساعات من أول إخراج للطلب هو نفس طلعة الصبح. */
const FIRST_WAVE_MS = 3 * 3_600_000;

export interface PlanRequest {
  branchId: string;
  branchName: string;
  requestedAt: string;
  // لسا مفتوح (مرسل أو طلع جزء منه). المسكّر باقيه ما رح يطلع
  open: boolean;
  lines: { productId: string; qtyPieces: number }[];
  // إخراجات الطلب بدون الملغي
  dispatches: { at: string; lines: { productId: string; qtyPieces: number }[] }[];
}

const sumByProduct = (lines: { productId: string; qtyPieces: number }[]) => {
  const map = new Map<string, number>();
  for (const l of lines) map.set(l.productId, (map.get(l.productId) ?? 0) + l.qtyPieces);
  return map;
};

/**
 * نواقص طلبية يوم لكل فرع وصنف (بالقطع):
 * - طلب الليل: اللي ما طلع مع طلعة الصبح، حتى لو طلع بعدين من إنتاج اليوم (فالخطة ما بتتغير بنص النهار).
 * - طلب إضافي بالنهار (بعد 10 الصبح): كله.
 * - طلب ليل ما طلع منه شي لسا: متوقع، اللي الموجود بالمصنع ما بيكفيه.
 * - طلب مسكّر: بس اللي طلع منه بعدين، لأن الباقي ما رح يطلع.
 */
export function planShortages(
  date: string,
  requests: PlanRequest[],
  batchesOf: (productId: string) => BatchStock[],
  piecesPerCakeOf: (productId: string) => number | null,
): { lines: DayLine[]; expected: boolean } {
  const lines: DayLine[] = [];
  const waiting = new Map<string, (DayLine & { key: string })[]>();
  requests.forEach((r, i) => {
    const extra = requestDay(new Date(r.requestedAt)) >= date;
    const first = Math.min(...r.dispatches.map((d) => Date.parse(d.at)));
    const isMorning = (at: string) => !extra && Date.parse(at) - first <= FIRST_WAVE_MS;
    const morning = sumByProduct(r.dispatches.filter((d) => isMorning(d.at)).flatMap((d) => d.lines));
    const later = sumByProduct(r.dispatches.filter((d) => !isMorning(d.at)).flatMap((d) => d.lines));
    for (const [productId, asked] of sumByProduct(r.lines)) {
      const line = { branchId: r.branchId, branchName: r.branchName, productId };
      if (r.open && !extra && r.dispatches.length === 0) {
        const list = waiting.get(productId) ?? [];
        waiting.set(productId, [...list, { ...line, qtyPieces: asked, key: `${i}` }]);
        continue;
      }
      const missing = Math.max(0, asked - (morning.get(productId) ?? 0));
      const qtyPieces = r.open ? missing : Math.min(missing, later.get(productId) ?? 0);
      if (qtyPieces > 0) lines.push({ ...line, qtyPieces });
    }
  });
  // نفس توزيع "توزيع اليوم" بالإخراج: الموجود بيتقسم على الفروع بالعدل
  for (const [productId, list] of waiting) {
    const { byLine } = fairAllocate(
      batchesOf(productId),
      list.map((l) => ({ key: l.key, qty: l.qtyPieces })),
      piecesPerCakeOf(productId),
    );
    for (const { key, ...l } of list) {
      const covered = byLine.get(key)!.reduce((s, b) => s + b.qty, 0);
      if (l.qtyPieces > covered) lines.push({ ...l, qtyPieces: l.qtyPieces - covered });
    }
  }
  return { lines, expected: waiting.size > 0 };
}

export interface PlanRow {
  product: DayProduct;
  min: number;
  short: number;
  // الحد الأدنى + النواقص، مقرّب لفوق لكيكة كاملة
  plan: number;
  produced: number;
  // الموجود هلا بالمصنع (بدون المنتهي)، معلومة بس
  stock: number;
}

/** الأصناف اللي إلها حد أدنى أو نواقص، بترتيب المنيو. */
export function buildPlan(
  products: DayProduct[],
  minOf: Map<string, number>,
  shortages: DayLine[],
  producedOf: Map<string, number>,
  stockOf: Map<string, number>,
): PlanRow[] {
  const shortOf = sumByProduct(shortages);
  return products.flatMap((product) => {
    const min = minOf.get(product.id) ?? 0;
    const short = shortOf.get(product.id) ?? 0;
    if (min + short === 0) return [];
    const unit = product.piecesPerCake ?? 1;
    return [
      {
        product,
        min,
        short,
        plan: Math.ceil((min + short) / unit) * unit,
        produced: producedOf.get(product.id) ?? 0,
        stock: stockOf.get(product.id) ?? 0,
      },
    ];
  });
}
