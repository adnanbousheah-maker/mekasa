import Link from "next/link";
import { RAW_PERIOD_LABELS, RAW_PERIOD_PRESETS, type RawPeriodPreset } from "../period-report";

const pill = (on: boolean) =>
  `flex h-10 shrink-0 items-center rounded-[10px] px-3.5 text-sm ${on ? "bg-ink font-semibold text-white" : "border border-line-strong bg-surface"}`;

/** تبويبات تقارير المواد: الاستهلاك | الاستلامات (بنفس الفترة). */
export function RawReportTabs({ current, query }: { current: "report" | "receipts"; query: string }) {
  const tabs = [
    ["report", "الاستهلاك"],
    ["receipts", "الاستلامات"],
  ] as const;
  return (
    <nav aria-label="التقرير" className="flex gap-1 rounded-xl bg-quiet p-1">
      {tabs.map(([key, label]) => (
        <Link
          key={key}
          href={`/admin/raw/${key}?${query}`}
          aria-current={current === key ? "page" : undefined}
          className={`flex h-11 flex-1 items-center justify-center rounded-[10px] text-[15px] ${current === key ? "bg-surface font-bold shadow-sm" : "text-muted"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** الفترة: أزرار جاهزة وفترة ثانية (من/لـ). `keep` = باقي الفلاتر اللي لازم تضل. */
export function RawPeriodNav({
  path,
  preset,
  from,
  to,
  today,
  keep = {},
}: {
  path: string;
  preset: RawPeriodPreset;
  from: string;
  to: string;
  today: string;
  keep?: Record<string, string>;
}) {
  const extra = Object.entries(keep).filter(([, v]) => v);
  const href = (p: string) => `${path}?${new URLSearchParams([["p", p], ...extra])}`;
  return (
    <div className="flex flex-col gap-2">
      <nav aria-label="الفترة" className="flex flex-wrap gap-1.5">
        {RAW_PERIOD_PRESETS.filter((p) => p !== "custom").map((p) => (
          <Link
            key={p}
            href={href(p)}
            aria-current={preset === p ? "page" : undefined}
            className={pill(preset === p)}
          >
            {RAW_PERIOD_LABELS[p]}
          </Link>
        ))}
      </nav>
      <form method="get" action={path} className="flex flex-wrap items-end gap-1.5">
        <input type="hidden" name="p" value="custom" />
        {extra.map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <label className="flex flex-col gap-0.5 text-xs text-muted">
          من
          <input
            type="date"
            name="from"
            dir="ltr"
            defaultValue={from}
            max={today}
            className="h-10 rounded-[10px] border border-line-strong bg-surface px-2 text-sm"
          />
        </label>
        <label className="flex flex-col gap-0.5 text-xs text-muted">
          لـ
          <input
            type="date"
            name="to"
            dir="ltr"
            defaultValue={to}
            max={today}
            className="h-10 rounded-[10px] border border-line-strong bg-surface px-2 text-sm"
          />
        </label>
        <button type="submit" className={pill(preset === "custom")}>
          {RAW_PERIOD_LABELS.custom}
        </button>
      </form>
    </div>
  );
}
