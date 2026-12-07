import Link from "next/link";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { ExportButton, PageHeader } from "@/features/admin/components/AdminBits";
import { requireManager } from "@/features/auth/session";
import { signedPhotoUrl } from "@/features/photos/queries";
import { amount } from "@/features/raw/logic";
import { rawPeriodReport } from "@/features/raw/queries";
import { resolvePeriod } from "@/features/reports/period";
import { countDay, formatClock, formatLongDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

const PRESETS = [
  ["month", "هالشهر"],
  ["last-month", "الشهر الماضي"],
  ["30d", "آخر 30 يوم"],
] as const;

// تقرير المواد الأولية لفترة (7 ديسمبر): المستلم من الموردين بفواتيره، والاستهلاك من فروقات الجرد.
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
  const period = resolvePeriod(today, one(params.p) ?? "month", one(params.from), one(params.to));
  const { materials, receipts } = await rawPeriodReport(period.from, period.to);
  const invoiceUrls = new Map(
    await Promise.all(
      receipts
        .filter((r) => r.invoicePath)
        .map(async (r) => [r.id, await signedPhotoUrl("invoices", r.invoicePath!)] as const),
    ),
  );
  const moved = materials.filter((m) => m.row.received || m.row.consumed || m.row.toBranches);
  const query = new URLSearchParams({
    p: period.preset,
    ...(period.preset === "custom" ? { from: period.from, to: period.to } : {}),
  });
  const days = [...new Set(receipts.map((r) => r.day))];
  const q = (n: number, unit: string) => (n === 0 ? "—" : amount(n, unit));

  return (
    <>
      <PageHeader
        title="تقرير المواد الأولية"
        subtitle={`${formatLongDate(period.from)} – ${formatLongDate(period.to)} · الاستهلاك = أول الفترة + المستلم − آخر الفترة (من الجرد)`}
        actions={<ExportButton href={`/admin/export/raw-report?${query}`} />}
      />
      <Link href="/admin/raw" className="text-sm text-muted underline">
        ← المواد الأولية
      </Link>

      <nav aria-label="الفترة" className="flex flex-wrap items-end gap-1.5">
        {PRESETS.map(([p, label]) => (
          <Link
            key={p}
            href={`/admin/raw/report?p=${p}`}
            aria-current={period.preset === p ? "page" : undefined}
            className={`flex h-10 items-center rounded-[10px] px-3.5 text-sm ${period.preset === p ? "bg-ink font-semibold text-white" : "border border-line-strong bg-surface"}`}
          >
            {label}
          </Link>
        ))}
        <form method="get" action="/admin/raw/report" className="flex flex-wrap items-end gap-1.5">
          <input type="hidden" name="p" value="custom" />
          <label className="flex flex-col gap-0.5 text-xs text-muted">
            من
            <input
              type="date"
              name="from"
              dir="ltr"
              defaultValue={period.from}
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
              defaultValue={period.to}
              max={today}
              className="h-10 rounded-[10px] border border-line-strong bg-surface px-2 text-sm"
            />
          </label>
          <button
            type="submit"
            className={`h-10 rounded-[10px] px-3.5 text-sm ${period.preset === "custom" ? "bg-ink font-semibold text-white" : "border border-line-strong bg-surface"}`}
          >
            اعرض
          </button>
        </form>
      </nav>

      <section
        aria-label="الاستهلاك"
        className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-5"
      >
        <h2 className="text-[17px] font-bold">الاستهلاك لكل مادة</h2>
        <p className="text-xs text-muted">
          من فروقات جرد المواد. الاستهلاك بيبين لحد آخر جرد بالفترة، و«زيادة» يعني الجرد طلع أكثر من المتوقع.
        </p>
        {moved.length === 0 && <span className="text-sm text-muted">ما في حركات بهالفترة.</span>}
        <ul className="flex flex-col md:hidden">
          {moved.map((m) => (
            <li
              key={m.id}
              className="flex flex-col gap-1 border-b border-line-soft py-2.5 text-sm last:border-b-0"
            >
              <span className="font-semibold">
                {m.code ? <span className="text-muted">{m.code} · </span> : null}
                {m.name}
              </span>
              <span>
                الاستهلاك:{" "}
                <b className={m.row.consumed < 0 ? "text-danger-text" : ""}>
                  {m.row.consumed < 0
                    ? `زيادة ${amount(-m.row.consumed, m.baseUnit)}`
                    : q(m.row.consumed, m.baseUnit)}
                </b>
              </span>
              <span className="text-muted">
                أول {q(m.row.opening, m.baseUnit)} · استلام {q(m.row.received, m.baseUnit)}
                {m.row.toBranches ? ` · للفروع ${amount(m.row.toBranches, m.baseUnit)}` : ""} · آخر{" "}
                {q(m.row.closing, m.baseUnit)}
              </span>
            </li>
          ))}
        </ul>
        {moved.length > 0 && (
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-start text-muted">
                  <th className="py-2 text-start font-medium">المادة</th>
                  <th className="py-2 text-start font-medium">أول الفترة</th>
                  <th className="py-2 text-start font-medium">المستلم</th>
                  <th className="py-2 text-start font-medium">طلع للفروع</th>
                  <th className="py-2 text-start font-medium">الاستهلاك</th>
                  <th className="py-2 text-start font-medium">آخر الفترة</th>
                </tr>
              </thead>
              <tbody>
                {moved.map((m) => (
                  <tr key={m.id} className="border-b border-line-soft last:border-b-0">
                    <td className="py-2 font-semibold">
                      {m.code ? <span className="text-muted">{m.code} · </span> : null}
                      {m.name}
                    </td>
                    <td className="py-2">{q(m.row.opening, m.baseUnit)}</td>
                    <td className="py-2">{q(m.row.received, m.baseUnit)}</td>
                    <td className="py-2">{q(m.row.toBranches, m.baseUnit)}</td>
                    <td className={`py-2 font-bold ${m.row.consumed < 0 ? "text-danger-text" : ""}`}>
                      {m.row.consumed < 0
                        ? `زيادة ${amount(-m.row.consumed, m.baseUnit)}`
                        : q(m.row.consumed, m.baseUnit)}
                    </td>
                    <td className="py-2">{q(m.row.closing, m.baseUnit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        aria-label="الاستلامات"
        className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-5"
      >
        <h2 className="text-[17px] font-bold">الاستلامات من الموردين ({receipts.length})</h2>
        {receipts.length === 0 && <span className="text-sm text-muted">ما في استلامات بهالفترة.</span>}
        {days.map((d) => (
          <div key={d} className="flex flex-col">
            <h3 className="mt-2 text-sm font-semibold text-muted">{formatLongDate(d)}</h3>
            {receipts
              .filter((r) => r.day === d)
              .map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line-soft py-2 text-sm last:border-b-0"
                >
                  <span className="grow">
                    <b>{r.materialName}</b> ·{" "}
                    {r.enteredQty && r.unitName
                      ? `${r.enteredQty} ${r.unitName} (${amount(r.qtyBase, r.baseUnit)})`
                      : amount(r.qtyBase, r.baseUnit)}
                    {r.supplierName ? ` · ${r.supplierName}` : ""}
                    <span className="text-muted">
                      {" "}
                      · {r.by ? `${r.by} · ` : ""}
                      {formatClock(new Date(r.at))}
                    </span>
                  </span>
                  {invoiceUrls.get(r.id) ? (
                    <a
                      href={invoiceUrls.get(r.id)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center rounded-xl border border-line px-3 text-xs font-semibold"
                    >
                      شوف الفاتورة
                    </a>
                  ) : (
                    <span className="text-xs text-muted">بدون فاتورة</span>
                  )}
                </div>
              ))}
          </div>
        ))}
      </section>
    </>
  );
}
