import { FilterForm } from "@/features/admin/components/FilterForm";
import { countsFilter, countsQuery, toQuery } from "@/features/reports/filters";
import Link from "next/link";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import {
  ExportButton,
  FilterLinks,
  PageHeader,
  tableClass,
  tdClass,
  theadRowClass,
  thClass,
} from "@/features/admin/components/AdminBits";
import { cakesLabel } from "@/features/reports/format";
import { countersForFilter, listReportLocations, pageCounts } from "@/features/reports/queries";
import { formatScheduleTime } from "@/features/settings/schemas";
import { formatClock, formatLongDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function CountsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Counts searchParams={searchParams} />
    </Suspense>
  );
}

const PAGE_SIZE = 50;

async function Counts({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const f = countsFilter(params);
  const rawPage = Number(typeof params.page === "string" ? params.page : 1);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const [locations, counters, { rows: counts, total }] = await Promise.all([
    listReportLocations(),
    countersForFilter(),
    pageCounts(countsQuery(f), page, PAGE_SIZE),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const location = f.location;
  const query = toQuery({ ...f });
  const pageHref = (n: number) => {
    const q = toQuery({ ...f, page: n > 1 ? String(n) : "" });
    return q ? `/admin/counts?${q}` : "/admin/counts";
  };

  return (
    <>
      <PageHeader
        title="الجرودات"
        subtitle="كل جرد مؤكد، مع الاستهلاك والأرقام المستحيلة"
        actions={<ExportButton href={`/admin/export/counts${query ? `?${query}` : ""}`} />}
      />
      <FilterLinks
        label="الموقع"
        current={location}
        hrefFor={(v) => {
          const q = toQuery({ ...f, location: v });
          return q ? `/admin/counts?${q}` : "/admin/counts";
        }}
        options={[{ value: "", label: "الكل" }, ...locations.map((l) => ({ value: l.id, label: l.name }))]}
      />
      <FilterForm
        action="/admin/counts"
        hidden={location ? { location } : {}}
        resetHref={location ? `/admin/counts?location=${location}` : "/admin/counts"}
        fields={[
          { kind: "date", name: "from", label: "من", value: f.from },
          { kind: "date", name: "to", label: "لـ", value: f.to },
          {
            kind: "select",
            name: "method",
            label: "الطريقة",
            value: f.method,
            options: [
              { value: "manual", label: "يدوي" },
              { value: "photo", label: "بالصورة" },
            ],
          },
          {
            kind: "select",
            name: "who",
            label: "مين جرد",
            value: f.who,
            options: counters.map((c) => ({ value: c.id, label: c.name })),
          },
          { kind: "check", name: "issues", label: "فيها أرقام مستحيلة أو تصحيحات", value: f.issues },
        ]}
        count={{ shown: counts.length, total }}
      />
      {/* الجوال: كرت لكل جرد بيفتح تفاصيله */}
      <ul aria-label="الجرودات" className="flex flex-col gap-2.5 md:hidden">
        {counts.length === 0 && (
          <li className="rounded-2xl border border-line bg-surface px-4 py-6 text-center text-muted">
            ما في جرودات لسا.
          </li>
        )}
        {counts.map((c) => (
          <li key={c.id}>
            <Link
              href={`/admin/counts/${c.id}`}
              className="flex flex-col gap-1 rounded-2xl border border-line bg-surface px-4 py-3"
            >
              <span className="flex items-baseline justify-between gap-3">
                <strong className="font-semibold">{c.locationName}</strong>
                <span className="text-sm text-muted">
                  {formatLongDate(c.businessDate)} ·{" "}
                  {c.scheduleTime ? formatScheduleTime(c.scheduleTime) : formatClock(new Date(c.startedAt))}
                </span>
              </span>
              <span className="text-sm text-muted">
                {c.countedBy} · {c.method === "photo" ? "بالصورة" : "يدوي"} ·{" "}
                <span className="text-ink tabular-nums">
                  {c.isVoided
                    ? "ملغي"
                    : c.isOpening
                      ? "افتتاحي"
                      : c.consumedCakes < 0
                        ? cakesLabel(c.consumedCakes)
                        : `استهلاك ${cakesLabel(c.consumedCakes)}`}
                </span>
              </span>
              {(c.impossibleLines > 0 || c.staffCorrectedLines > 0) && (
                <span className="flex flex-wrap gap-1.5">
                  {c.impossibleLines > 0 && (
                    <span className="rounded-[10px] bg-danger-soft px-2.5 py-0.5 text-xs font-semibold text-danger-text">
                      {c.impossibleLines} رقم مستحيل
                    </span>
                  )}
                  {c.staffCorrectedLines > 0 && (
                    <span className="rounded-[10px] bg-warn-chip px-2.5 py-0.5 text-xs text-warn-text">
                      الموظف صحح {c.staffCorrectedLines}
                    </span>
                  )}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
        <table className={`${tableClass} min-w-[760px]`}>
          <thead>
            <tr className={theadRowClass}>
              <th scope="col" className={thClass}>
                الجرد
              </th>
              <th scope="col" className={thClass}>
                الموظف
              </th>
              <th scope="col" className={thClass}>
                الطريقة
              </th>
              <th scope="col" className={thClass}>
                الاستهلاك
              </th>
              <th scope="col" className={thClass}>
                ملاحظات
              </th>
            </tr>
          </thead>
          <tbody>
            {counts.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted">
                  ما في جرودات لسا.
                </td>
              </tr>
            )}
            {counts.map((c) => (
              <tr key={c.id} className="border-t border-line-soft">
                <th scope="row" className={`${tdClass} text-right`}>
                  <Link
                    href={`/admin/counts/${c.id}`}
                    className="font-semibold underline-offset-4 hover:underline"
                  >
                    {c.locationName} · {formatLongDate(c.businessDate)}{" "}
                    {c.scheduleTime ? formatScheduleTime(c.scheduleTime) : formatClock(new Date(c.startedAt))}
                  </Link>
                </th>
                <td className={tdClass}>{c.countedBy}</td>
                <td className={tdClass}>{c.method === "photo" ? "بالصورة" : "يدوي"}</td>
                <td className={`${tdClass} tabular-nums`}>
                  {c.isVoided ? "ملغي" : c.isOpening ? "افتتاحي" : cakesLabel(c.consumedCakes)}
                </td>
                <td className={tdClass}>
                  <span className="flex flex-wrap gap-1.5">
                    {c.impossibleLines > 0 && (
                      <span className="rounded-[10px] bg-danger-soft px-2.5 py-0.5 text-xs font-semibold text-danger-text">
                        {c.impossibleLines} رقم مستحيل
                      </span>
                    )}
                    {c.staffCorrectedLines > 0 && (
                      <span className="rounded-[10px] bg-warn-chip px-2.5 py-0.5 text-xs text-warn-text">
                        الموظف صحح {c.staffCorrectedLines}
                      </span>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav aria-label="الصفحات" className="mt-4 flex items-center justify-center gap-3 text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="flex h-12 items-center rounded-xl border border-line-strong px-4">
              الأحدث
            </Link>
          ) : null}
          <span className="text-muted">
            صفحة {page} من {pages}
          </span>
          {page < pages ? (
            <Link href={pageHref(page + 1)} className="flex h-12 items-center rounded-xl border border-line-strong px-4">
              الأقدم
            </Link>
          ) : null}
        </nav>
      )}
    </>
  );
}
