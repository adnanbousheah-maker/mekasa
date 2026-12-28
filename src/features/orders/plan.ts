import { businessDate, requestDay } from "@/lib/time";
import type { DayLine, DayProduct } from "./day-summary";
import { fairAllocate, type BatchStock } from "./logic";

// خطة الإنتاج اليومي (معادلة صاحب المشروع، 27 و28 ديسمبر):
// إنتاج اليوم = الحد الأدنى بالمصنع + نواقص طلبية اليوم − المتبقي بعد إخراج الطلبيات.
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
  dispatches: { id: string; at: string; lines: { productId: string; qtyPieces: number }[] }[];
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
 *
 * `remainingShift`: فرق المتبقي عن الموجود بالدفتر. اللي طلع بعد طلعة الصبح من الدفعات القديمة بيرجع
 * (لأنه محسوب بالنواقص)، واللي رح يطلع لطلبات لسا بانتظار الإخراج بينقص.
 */
export function planShortages(
  date: string,
  requests: PlanRequest[],
  batchesOf: (productId: string) => BatchStock[],
  piecesPerCakeOf: (productId: string) => number | null,
  // قديش طلع بهالإخراج من دفعات الأيام اللي قبل
  oldPiecesOf: (dispatchId: string, productId: string) => number = () => 0,
): { lines: DayLine[]; expected: boolean; remainingShift: Map<string, number> } {
  const lines: DayLine[] = [];
  const remainingShift = new Map<string, number>();
  const shift = (productId: string, qty: number) => {
    if (qty !== 0) remainingShift.set(productId, (remainingShift.get(productId) ?? 0) + qty);
  };
  const waiting = new Map<string, (DayLine & { key: string })[]>();
  requests.forEach((r, i) => {
    const extra = requestDay(new Date(r.requestedAt)) >= date;
    const first = Math.min(...r.dispatches.map((d) => Date.parse(d.at)));
    const isMorning = (at: string) => !extra && Date.parse(at) - first <= FIRST_WAVE_MS;
    const morning = sumByProduct(r.dispatches.filter((d) => isMorning(d.at)).flatMap((d) => d.lines));
    const laterTrips = r.dispatches.filter((d) => !isMorning(d.at));
    const later = sumByProduct(laterTrips.flatMap((d) => d.lines));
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
      const laterOld = laterTrips.reduce((s, d) => s + oldPiecesOf(d.id, productId), 0);
      shift(productId, Math.min(laterOld, qtyPieces));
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
      const taken = byLine.get(key)!;
      const covered = taken.reduce((s, b) => s + b.qty, 0);
      shift(productId, -taken.reduce((s, b) => s + (b.productionDate < date ? b.qty : 0), 0));
      if (l.qtyPieces > covered) lines.push({ ...l, qtyPieces: l.qtyPieces - covered });
    }
  }
  return { lines, expected: waiting.size > 0, remainingShift };
}

export interface PlanRow {
  product: DayProduct;
  min: number;
  short: number;
  // المتبقي بالمصنع من الأيام اللي قبل بعد إخراج الطلبيات (بدون المنتهي)
  remaining: number;
  // الحد الأدنى + النواقص − المتبقي، مقرّب لفوق لكيكة كاملة، ومش أقل من صفر
  plan: number;
  produced: number;
}

/** الأصناف اللي إلها حد أدنى أو نواقص، بترتيب المنيو. */
export function buildPlan(
  products: DayProduct[],
  minOf: Map<string, number>,
  shortages: DayLine[],
  producedOf: Map<string, number>,
  remainingOf: Map<string, number>,
): PlanRow[] {
  const shortOf = sumByProduct(shortages);
  return products.flatMap((product) => {
    const min = minOf.get(product.id) ?? 0;
    const short = shortOf.get(product.id) ?? 0;
    if (min + short === 0) return [];
    const unit = product.piecesPerCake ?? 1;
    const remaining = Math.max(0, remainingOf.get(product.id) ?? 0);
    return [
      {
        product,
        min,
        short,
        remaining,
        plan: Math.ceil(Math.max(0, min + short - remaining) / unit) * unit,
        produced: producedOf.get(product.id) ?? 0,
      },
    ];
  });
}
