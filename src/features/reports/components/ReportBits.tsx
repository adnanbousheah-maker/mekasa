import type { ReactNode } from "react";
import { DAY_NAMES, dayNumberOf } from "@/lib/day-number";
import { change } from "../period";

/** رقم بمنزلة وحدة بالكثير. */
export function num(n: number): string {
  return (Math.round(n * 10) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 });
}

/**
 * التغيير عن الفترة اللي قبلها. "أحسن" بيتحدد حسب المؤشر (التالف لما ينزل أحسن، الالتزام لما يطلع).
 * السهم والكلمة مع اللون، مش اللون لحاله.
 */
export function Delta({
  now,
  before,
  better,
}: {
  now: number;
  before: number;
  better: "up" | "down" | "none";
}) {
  const pct = change(now, before);
  if (pct === null) return <span className="text-xs text-muted">ما في أرقام قبل للمقارنة</span>;
  if (pct === 0) return <span className="text-xs text-muted">نفس الفترة اللي قبل</span>;
  const up = pct > 0;
  const good = better === "none" ? null : (better === "up") === up;
  const tone = good === null ? "text-muted" : good ? "text-ok-text" : "text-danger-text";
  return (
    <span className={`text-xs font-semibold ${tone}`}>
      {up ? "▲" : "▼"} {Math.abs(pct)}% {up ? "أكثر" : "أقل"} من الفترة اللي قبل
    </span>
  );
}

export function StatTile({
  label,
  value,
  unit,
  delta,
  note,
}: {
  label: string;
  value: string;
  unit?: string;
  delta?: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="flex min-w-[170px] flex-1 flex-col gap-1 rounded-2xl border border-line bg-surface p-4">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="text-[26px] leading-tight font-bold tabular-nums">
        {value}
        {unit && <span className="ms-1 text-sm font-normal text-muted">{unit}</span>}
      </span>
      {delta}
      {note && <span className="text-xs text-muted">{note}</span>}
    </div>
  );
}

/**
 * الاستهلاك اليومي (10 ديسمبر، كان أعمدة بدون أرقام وتواريخ): جدول سطر لكل يوم (الأحدث فوق)
 * وعمود لكل فرع، بكل خانة الرقم وشريط رفيع بنفس المقياس لكل الفروع. أعلى يوم لكل فرع بالخط العريض،
 * والمجموع تحت. بينقرأ على الجوال بدون مرور.
 */
export function DailyColumns({
  days,
  rows,
  max,
}: {
  days: string[];
  rows: { label: string; values: number[] }[];
  max: number;
}) {
  const top = Math.max(max, 1);
  const multi = rows.length > 1;
  const peak = rows.map((r) => Math.max(0, ...r.values));
  const order = days.map((_, i) => i).reverse();
  const dayTotal = (i: number) => rows.reduce((s, r) => s + (r.values[i] ?? 0), 0);
  const sum = (r: { values: number[] }) => r.values.reduce((s, v) => s + v, 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">الاستهلاك اليومي بالكيكات</caption>
        <thead>
          <tr className="border-b border-line text-muted">
            <th scope="col" className="py-2 pe-3 text-start font-medium whitespace-nowrap">
              اليوم
            </th>
            {rows.map((r) => (
              <th
                key={r.label}
                scope="col"
                className="min-w-[76px] px-2 py-2 text-start font-semibold text-ink"
              >
                {r.label}
              </th>
            ))}
            {multi && (
              <th
                scope="col"
                className="hidden py-2 ps-2 text-end font-medium whitespace-nowrap sm:table-cell"
              >
                المجموع
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {order.map((i) => {
            const total = dayTotal(i);
            return (
              <tr key={days[i]} className={`border-b border-line-soft ${total === 0 ? "text-muted" : ""}`}>
                <th scope="row" className="py-2 pe-3 text-start align-top font-normal whitespace-nowrap">
                  <span className="block font-semibold tabular-nums">{dayMonth(days[i])}</span>
                  <span className="block text-xs text-muted">{DAY_NAMES[dayNumberOf(days[i])]}</span>
                </th>
                {rows.map((r, k) => {
                  const v = r.values[i] ?? 0;
                  return (
                    <td key={r.label} className="px-2 py-2 align-top">
                      <span className={`block tabular-nums ${v > 0 && v === peak[k] ? "font-bold" : ""}`}>
                        {v > 0 ? num(v) : "—"}
                      </span>
                      <span className="mt-1 block h-1.5 rounded-full bg-quiet" aria-hidden="true">
                        {v > 0 && (
                          <span
                            className="block h-full rounded-full bg-ink"
                            style={{ width: `${Math.max(4, (v / top) * 100)}%` }}
                          />
                        )}
                      </span>
                    </td>
                  );
                })}
                {multi && (
                  <td className="hidden py-2 ps-2 text-end align-top font-semibold tabular-nums sm:table-cell">
                    {total > 0 ? num(total) : "—"}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-line font-bold">
            <th scope="row" className="py-2.5 pe-3 text-start">
              المجموع
            </th>
            {rows.map((r) => (
              <td key={r.label} className="px-2 py-2.5 tabular-nums">
                <span className="block">{num(sum(r))}</span>
                <span className="block text-xs font-normal text-muted">كيكة</span>
              </td>
            ))}
            {multi && (
              <td className="hidden py-2.5 ps-2 text-end tabular-nums sm:table-cell">
                {num(rows.reduce((s, r) => s + sum(r), 0))}
              </td>
            )}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** "9/12" */
function dayMonth(iso: string): string {
  return `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
}
