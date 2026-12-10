// تقرير المواد الأولية لفترة (7 ديسمبر): لكل مادة أول الفترة + المستلم − آخر الفترة = اللي راح.
// اللي راح = الاستهلاك (فروقات الجرد) + اللي طلع للفروع. الحساب بالوحدة الأساسية، والأيام أيام جرد (5 الصبح).

export type RawMoveKind = "receipt" | "issue" | "opening_balance" | "count_adjustment" | "admin_correction";

export interface RawLedgerMove {
  materialId: string;
  day: string; // يوم الجرد YYYY-MM-DD
  kind: RawMoveKind;
  qtyBase: number;
  // صرف لطلب فرع (مش صرف قديم للإنتاج)
  toBranch: boolean;
}

export interface RawPeriodRow {
  materialId: string;
  // الموجود أول الفترة (مع الرصيد الافتتاحي إذا أول جرد للمادة صار جوا الفترة)
  opening: number;
  received: number;
  // طلع لطلبات الفروع
  toBranches: number;
  // الاستهلاك = نقص الجرد (والصرف القديم للإنتاج)، الزيادة بالجرد بتنقصه
  consumed: number;
  closing: number;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function summarizeRawPeriod(
  moves: RawLedgerMove[],
  from: string,
  to: string,
): Map<string, RawPeriodRow> {
  const rows = new Map<string, RawPeriodRow>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { materialId: id, opening: 0, received: 0, toBranches: 0, consumed: 0, closing: 0 };
      rows.set(id, r);
    }
    return r;
  };
  for (const m of moves) {
    if (m.day > to) continue;
    const r = row(m.materialId);
    if (m.day < from) {
      r.opening += m.qtyBase;
      continue;
    }
    // رصيد افتتاحي أو تصحيح وحدة (opening_balance) جوا الفترة مش استهلاك
    if (m.kind === "opening_balance") r.opening += m.qtyBase;
    else if (m.kind === "receipt") r.received += m.qtyBase;
    else if (m.kind === "issue" && m.toBranch) r.toBranches -= m.qtyBase;
    else r.consumed -= m.qtyBase;
  }
  for (const r of rows.values()) {
    r.opening = r3(r.opening);
    r.received = r3(r.received);
    r.toBranches = r3(r.toBranches);
    r.consumed = r3(r.consumed);
    r.closing = r3(r.opening + r.received - r.toBranches - r.consumed);
  }
  return rows;
}

// ─── الاستهلاك مقسّم: كل يوم، كل أسبوع، كل شهر (10 ديسمبر) ───────────────────

export type RawBucketBy = "day" | "week" | "month";

const DAY_MS = 86_400_000;
const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const msOf = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** بداية الأسبوع (السبت، متل تقارير الإدارة). */
export function weekStartOf(day: string): string {
  const ms = msOf(day);
  // getUTCDay: الأحد 0 … السبت 6، فالأيام من السبت = (اليوم + 1) % 7
  return isoOf(ms - ((new Date(ms).getUTCDay() + 1) % 7) * DAY_MS);
}

/** مفتاح المجموعة لليوم: اليوم نفسه، أو أول الأسبوع (السبت)، أو "YYYY-MM". */
export function bucketOf(day: string, by: RawBucketBy): string {
  if (by === "day") return day;
  if (by === "week") return weekStartOf(day);
  return day.slice(0, 7);
}

/** كل المجموعات بالفترة، من الأقدم. */
export function bucketKeys(from: string, to: string, by: RawBucketBy): string[] {
  const keys: string[] = [];
  for (let ms = msOf(from); ms <= msOf(to); ms += DAY_MS) {
    const k = bucketOf(isoOf(ms), by);
    if (keys[keys.length - 1] !== k) keys.push(k);
  }
  return keys;
}

/** التقسيم الافتراضي حسب طول الفترة. */
export function defaultBucketBy(days: number): RawBucketBy {
  if (days <= 14) return "day";
  if (days <= 92) return "week";
  return "month";
}

/**
 * الاستهلاك لكل مادة بكل مجموعة: نقص الجرد + تصحيحات الأدمن + الصرف القديم للإنتاج.
 * اللي طلع للفروع والاستلام والرصيد الافتتاحي مش استهلاك. الزيادة بالجرد بتنقص.
 */
export function consumptionBuckets(
  moves: RawLedgerMove[],
  from: string,
  to: string,
  by: RawBucketBy,
): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const m of moves) {
    if (m.day < from || m.day > to) continue;
    const counts =
      m.kind === "count_adjustment" || m.kind === "admin_correction" || (m.kind === "issue" && !m.toBranch);
    if (!counts) continue;
    let row = out.get(m.materialId);
    if (!row) out.set(m.materialId, (row = new Map()));
    const k = bucketOf(m.day, by);
    row.set(k, r3((row.get(k) ?? 0) - m.qtyBase));
  }
  return out;
}

export const RAW_PERIOD_PRESETS = [
  "today",
  "yesterday",
  "week",
  "last-week",
  "month",
  "last-month",
  "30d",
  "custom",
] as const;
export type RawPeriodPreset = (typeof RAW_PERIOD_PRESETS)[number];

export const RAW_PERIOD_LABELS: Record<RawPeriodPreset, string> = {
  today: "اليوم",
  yesterday: "امبارح",
  week: "هالأسبوع",
  "last-week": "الأسبوع الماضي",
  month: "هالشهر",
  "last-month": "الشهر الماضي",
  "30d": "آخر 30 يوم",
  custom: "فترة ثانية",
};
