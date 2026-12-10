// فترات تقارير المواد: نفس فترات تقارير الإدارة، وفوقها اليوم وامبارح (بأيام الجرد، 5 الصبح).
import { resolvePeriod } from "@/features/reports/period";
import { addDays } from "@/features/reports/format";
import { RAW_PERIOD_PRESETS, type RawBucketBy, type RawPeriodPreset } from "./period-report";
import { DAY_NAMES, dayNumberOf } from "@/lib/day-number";
import { MONTH_NAMES } from "@/lib/time";

export interface RawPeriod {
  preset: RawPeriodPreset;
  from: string;
  to: string;
  days: number;
}

export function resolveRawPeriod(
  today: string,
  preset: string | undefined,
  from?: string,
  to?: string,
  fallback: RawPeriodPreset = "month",
): RawPeriod {
  const p = (RAW_PERIOD_PRESETS as readonly string[]).includes(preset ?? "")
    ? (preset as RawPeriodPreset)
    : fallback;
  if (p === "today") return { preset: p, from: today, to: today, days: 1 };
  if (p === "yesterday") {
    const y = addDays(today, -1);
    return { preset: p, from: y, to: y, days: 1 };
  }
  const r = resolvePeriod(today, p, from, to);
  // فترة ثانية غلط بترجع لهالأسبوع بـ resolvePeriod
  return { preset: r.preset, from: r.from, to: r.to, days: r.days };
}

const dm = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

/** اسم المجموعة: "الثلاثاء 9/12"، "6/12 – 12/12"، "ديسمبر 2026". الأسبوع بينقص لحد الفترة. */
export function bucketLabel(key: string, by: RawBucketBy, from: string, to: string): string {
  if (by === "day") return `${DAY_NAMES[dayNumberOf(key)]} ${dm(key)}`;
  if (by === "week") {
    const start = key < from ? from : key;
    const end6 = addDays(key, 6);
    const end = end6 > to ? to : end6;
    return start === end ? dm(start) : `${dm(start)} – ${dm(end)}`;
  }
  return `${MONTH_NAMES[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
}
