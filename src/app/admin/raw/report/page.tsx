import Link from "next/link";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { ExportButton, PageHeader } from "@/features/admin/components/AdminBits";
import { requireManager } from "@/features/auth/session";
import { RawPeriodNav, RawReportTabs } from "@/features/raw/components/RawReportNav";
import { amount } from "@/features/raw/logic";
import { bucketKeys, defaultBucketBy, type RawBucketBy } from "@/features/raw/period-report";
import { rawPeriodReport } from "@/features/raw/queries";
import { bucketLabel, resolveRawPeriod } from "@/features/raw/raw-period";
import { StatTile } from "@/features/reports/components/ReportBits";
import { matches } from "@/features/reports/filters";
import { countDay, formatLongDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

const BY_LABELS: Record<RawBucketBy, string> = { day: "كل يوم", week: "كل أسبوع", month: "كل شهر" };
const PER_LABELS: Record<RawBucketBy, string> = { day: "باليوم", week: "بالأسبوع", month: "بالشهر" };

// تقرير استهلاك المواد الأولية (10 ديسمبر): لفترة، ومقسّم كل يوم / أسبوع / شهر. الاستهلاك من فروقات
// الجرد (+ تصحيحات الأدمن والصرف القديم). قراءة واحدة للدفتر، والتقسيم بالسيرفر.
export default function RawReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <RawReport searchParams={searchParams} />
    </Suspense>
  );
}

async function RawReport({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  await requireManager();
  const today = countDay(new Date());
  const period = resolveRawPeriod(today, one(params.p), one(params.from), one(params.to));
  const byParam = one(params.by);
  const by: RawBucketBy =
    byParam === "day" || byParam === "week" || byParam === "month" ? byParam : defaultBucketBy(period.days);
  const q = (one(params.q) ?? "").trim().slice(0, 60);
  const { materials, receipts, buckets, countDays } = await rawPeriodReport(period.from, period.to, by);
  const keys = bucketKeys(period.from, period.to, by).reverse();

  const periodQuery = new URLSearchParams({
    p: period.preset,
    ...(period.preset === "custom" ? { from: period.from, to: period.to } : {}),
  });
  const withBy = (b: RawBucketBy) =>
    `/admin/raw/report?${new URLSearchParams([...periodQuery, ["by", b], ...(q ? [["q", q]] : [])])}`;

  const moved = materials
    .filter((m) => m.row.received || m.row.consumed || m.row.toBranches)
    .filter((m) => !q || matches(q, m.name, m.code));
  const consumedCount = moved.filter((m) => m.row.consumed > 0).length;
  const receiptsCount = new Set(receipts.map((r) => `${r.at}|${r.byId}|${r.invoicePath}`)).size;
  const fmt = (n: number, unit: string) => (n === 0 ? "—" : amount(n, unit));

  return (
    <>
      <PageHeader
        title="تقارير المواد الأولية"
        subtitle={`${formatLongDate(period.from)}${period.from !== period.to ? ` – ${formatLongDate(period.to)}` : ""}`}
        actions={<ExportButton href={`/admin/export/raw-report?${periodQuery}&by=${by}`} />}
      />
      <Link href="/admin/raw" className="text-sm text-muted underline">
        ← المواد الأولية
      </Link>
      <RawReportTabs current="report" query={periodQuery.toString()} />
      <RawPeriodNav
        path="/admin/raw/report"
        preset={period.preset}
        from={period.from}
        to={period.to}
        today={today}
        keep={{ by: byParam ?? "", q }}
      />

      <div className="flex flex-wrap gap-2.5">
        <StatTile
          label="مواد انصرفت"
          value={String(consumedCount)}
          note={`من ${moved.length} مادة إلها حركة`}
        />
        <StatTile
          label="أيام فيها جرد مواد"
          value={`${countDays.length} من ${period.days}`}
          note="الاستهلاك بينحسب من الجرد، فاليوم بدون جرد بيبين مع اليوم اللي بعده"
        />
        <StatTile
          label="استلامات من الموردين"
          value={String(receiptsCount)}
          note={
            <Link href={`/admin/raw/receipts?${periodQuery}`} className="underline">
              شوف تقرير الاستلامات
            </Link>
          }
        />
      </div>

      <section
        aria-label="الاستهلاك"
        className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 md:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-bold">الاستهلاك لكل مادة</h2>
          {period.days > 1 && (
            <nav aria-label="قسّم" className="flex gap-1 rounded-xl bg-quiet p-1 text-sm">
              {(["day", "week", "month"] as const).map((b) => (
                <Link
                  key={b}
                  href={withBy(b)}
                  aria-current={by === b ? "page" : undefined}
                  className={`flex h-9 items-center rounded-lg px-3 ${by === b ? "bg-surface font-bold shadow-sm" : "text-muted"}`}
                >
                  {BY_LABELS[b]}
                </Link>
              ))}
            </nav>
          )}
        </div>
        <form method="get" action="/admin/raw/report" className="flex gap-1.5">
          {[...periodQuery, ...(byParam ? [["by", byParam]] : [])].map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="دوّر على مادة أو كود"
            aria-label="دوّر على مادة"
            className="h-11 min-w-0 flex-1 rounded-[10px] border border-line-strong bg-surface px-3 text-sm"
          />
          <button type="submit" className="h-11 rounded-[10px] bg-ink px-4 text-sm font-semibold text-white">
            دوّر
          </button>
        </form>
        <p className="text-xs text-muted">
          كبسة على المادة بتفتح استهلاكها {BY_LABELS[by]}. «زيادة» يعني الجرد طلع أكثر من المتوقع.
        </p>
        {moved.length === 0 && <span className="text-sm text-muted">ما في حركات بهالفترة.</span>}

        <ul className="flex flex-col">
          {moved.map((m) => {
            const row = buckets.get(m.id);
            const values = keys.map((k) => ({ key: k, value: row?.get(k) ?? 0 }));
            const max = Math.max(...values.map((v) => Math.abs(v.value)), 0);
            const avg = keys.length > 1 ? m.row.consumed / keys.length : null;
            const over = m.row.consumed < 0;
            return (
              <li key={m.id} className="border-b border-line-soft last:border-b-0">
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-semibold">{m.name}</span>
                      {m.code && (
                        <span className="text-xs text-muted" dir="ltr">
                          {m.code}
                        </span>
                      )}
                    </span>
                    <span className="flex flex-col items-end text-end">
                      <b className={`tabular-nums ${over ? "text-danger-text" : ""}`}>
                        {over
                          ? `زيادة ${amount(-m.row.consumed, m.baseUnit)}`
                          : fmt(m.row.consumed, m.baseUnit)}
                      </b>
                      {avg !== null && avg > 0 && (
                        <span className="text-xs text-muted">
                          معدل {amount(Math.round(avg * 100) / 100, m.baseUnit)} {PER_LABELS[by]}
                        </span>
                      )}
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-muted transition-transform group-open:rotate-180"
                    >
                      ▾
                    </span>
                  </summary>
                  <div className="flex flex-col gap-3 pb-4">
                    {keys.length > 1 && (
                      <ul className="flex flex-col gap-1.5">
                        {values.map((v) => (
                          <li
                            key={v.key}
                            className="grid grid-cols-[96px_1fr_auto] items-center gap-2 text-sm"
                          >
                            <span className="text-muted">
                              {bucketLabel(v.key, by, period.from, period.to)}
                            </span>
                            <span className="h-4 rounded bg-quiet">
                              {v.value !== 0 && (
                                <span
                                  className={`block h-full rounded ${v.value < 0 ? "bg-danger" : "bg-ink"}`}
                                  style={{ width: `${Math.max(3, (Math.abs(v.value) / (max || 1)) * 100)}%` }}
                                />
                              )}
                            </span>
                            <span
                              className={`min-w-16 text-end tabular-nums ${v.value < 0 ? "text-danger-text" : v.value === max && max > 0 ? "font-bold" : ""}`}
                            >
                              {v.value === 0
                                ? "—"
                                : v.value < 0
                                  ? `+${amount(-v.value, m.baseUnit)}`
                                  : amount(v.value, m.baseUnit)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <dl className="grid grid-cols-2 gap-2 rounded-xl bg-quiet p-3 text-sm sm:grid-cols-4">
                      <div>
                        <dt className="text-xs text-muted">أول الفترة</dt>
                        <dd className="font-semibold">{fmt(m.row.opening, m.baseUnit)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">المستلم</dt>
                        <dd className="font-semibold">{fmt(m.row.received, m.baseUnit)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">طلع للفروع</dt>
                        <dd className="font-semibold">{fmt(m.row.toBranches, m.baseUnit)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">آخر الفترة</dt>
                        <dd className="font-semibold">{fmt(m.row.closing, m.baseUnit)}</dd>
                      </div>
                    </dl>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
