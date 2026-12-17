import { FilterForm } from "@/features/admin/components/FilterForm";
import { applyWasteFilter, toQuery, wasteFilter } from "@/features/reports/filters";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { DayBadge } from "@/components/ui/DayBadge";
import { ProductName } from "@/components/ui/ProductName";
import {
  Bars,
  ExportButton,
  FilterLinks,
  Kpi,
  PageHeader,
  tableClass,
  tdClass,
  theadRowClass,
  thClass,
} from "@/features/admin/components/AdminBits";
import { RANGE_LABELS, percent, toCakes, totalCakesAndPieces, type Range } from "@/features/reports/format";
import { listReportLocations, listWaste } from "@/features/reports/queries";
import { VoidButton } from "@/features/voids/components/VoidButton";
import type { DayNumber } from "@/lib/day-number";
import { formatClock, formatLongDate } from "@/lib/time";
import { countWord, formatQuantityCompact } from "@/lib/units";

const TOTAL_LABELS: Record<Range, string> = {
  today: "التالف اليوم",
  week: "التالف هالأسبوع",
  month: "التالف هالشهر",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// design/admin/AdminWaste.dc.html
export default function WastePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Waste searchParams={searchParams} />
    </Suspense>
  );
}

async function Waste({ searchParams }: { searchParams: SearchParams }) {
  const f = wasteFilter(await searchParams);
  const range = f.range;
  const [{ from, rows: all, dispatchedPieces }, locations] = await Promise.all([
    listWaste(range),
    listReportLocations(),
  ]);
  const rows = applyWasteFilter(all, f);
  const query = toQuery({ ...f });
  const keep = (extra: Record<string, string>) => toQuery({ ...f, ...extra });

  const total = totalCakesAndPieces(rows.map((r) => ({ qty: r.qtyPieces, piecesPerCake: r.piecesPerCake })));
  const branchPieces = rows
    .filter((r) => locations.find((l) => l.id === r.locationId)?.kind === "branch")
    .reduce((s, r) => s + r.qtyPieces, 0);
  const ratio = percent(branchPieces, dispatchedPieces);
  const reasonCounts = [...new Set(rows.map((r) => r.reasonName))].map((reason) => ({
    reason,
    n: rows.filter((r) => r.reasonName === reason).length,
  }));
  const top = [...reasonCounts].sort((a, b) => b.n - a.n)[0];
  const byLocation = locations.map((l) => ({
    label: l.name,
    value:
      Math.round(
        rows
          .filter((r) => r.locationId === l.id)
          .reduce((s, r) => s + toCakes(r.qtyPieces, r.piecesPerCake), 0) * 10,
      ) / 10,
  }));

  return (
    <>
      <PageHeader
        title="التالف"
        subtitle={range === "today" ? "اليوم" : `من ${formatLongDate(from)} لليوم`}
        actions={
          <>
            <FilterLinks
              label="الفترة"
              current={range}
              hrefFor={(v) => `/admin/waste?${keep({ range: v })}`}
              options={(["today", "week", "month"] as Range[]).map((r) => ({
                value: r,
                label: RANGE_LABELS[r],
              }))}
            />
            <ExportButton href={`/admin/export/waste?${query}`} />
          </>
        }
      />
      <FilterForm
        action="/admin/waste"
        hidden={{ range }}
        fields={[
          {
            kind: "select",
            name: "location",
            label: "الموقع",
            value: f.location,
            options: locations.map((l) => ({ value: l.id, label: l.name })),
          },
          {
            kind: "select",
            name: "reason",
            label: "السبب",
            value: f.reason,
            options: [...new Set(all.map((r) => r.reasonName))].sort().map((r) => ({ value: r, label: r })),
          },
          {
            kind: "select",
            name: "who",
            label: "مين سجّل",
            value: f.who,
            options: [...new Set(all.map((r) => r.recordedBy))].sort().map((r) => ({ value: r, label: r })),
          },
          { kind: "text", name: "q", label: "الصنف أو الملاحظة", value: f.q, placeholder: "دوّر…" },
        ]}
        resetHref={`/admin/waste?range=${range}`}
        count={{ shown: rows.length, total: all.length }}
      />
      <div className="flex flex-wrap gap-3">
        <Kpi
          label={TOTAL_LABELS[range]}
          value={`${total.cakes} ${countWord(total.cakes, "cake")}`}
          note={`+ ${total.pieces} ${countWord(total.pieces, "piece")}`}
        />
        <Kpi
          label="نسبة من اللي استلمته الفروع"
          value={ratio === null ? "—" : `${ratio}%`}
          note={ratio === null ? "ما في استلام بهالفترة" : undefined}
        />
        <Kpi
          label="أكثر سبب"
          value={top && top.n > 0 ? top.reason : "—"}
          note={top && top.n > 0 ? `${top.n} من ${rows.length}` : undefined}
        />
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <section className="flex flex-[1_1_280px] flex-col gap-3.5 rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-[17px] font-bold">حسب الموقع (كيكة)</h2>
          <Bars items={byLocation} />
        </section>
        <section className="scroll-hint min-w-0 flex-[999_1_560px] overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className={`${tableClass} min-w-[720px]`}>
            <thead>
              <tr className={theadRowClass}>
                <th scope="col" className={thClass}>
                  الوقت
                </th>
                <th scope="col" className={thClass}>
                  الموقع
                </th>
                <th scope="col" className={thClass}>
                  الصنف
                </th>
                <th scope="col" className={thClass}>
                  الكمية
                </th>
                <th scope="col" className={thClass}>
                  السبب
                </th>
                <th scope="col" className={thClass}>
                  صورة
                </th>
                <th scope="col" className={thClass}>
                  <span className="sr-only">إلغاء</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted">
                    ما في تالف بهالفترة.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line-soft">
                  <td className={`${tdClass} whitespace-nowrap text-muted`}>
                    {formatLongDate(r.occurredAt.slice(0, 10))} {formatClock(new Date(r.occurredAt))}
                  </td>
                  <td className={tdClass}>{r.locationName}</td>
                  <td className={tdClass}>
                    <span className="inline-flex items-center gap-1.5">
                      {r.dayNumber && <DayBadge day={r.dayNumber as DayNumber} size="sm" />}
                      <ProductName name={r.productName} className="font-semibold" />
                    </span>
                  </td>
                  <td className={`${tdClass} tabular-nums`}>
                    {formatQuantityCompact(r.qtyPieces, r.piecesPerCake)}
                  </td>
                  <td className={tdClass}>
                    {r.reasonName}
                    {r.note ? ` · ${r.note}` : ""}
                    <span className="block text-xs text-muted">{r.recordedBy}</span>
                  </td>
                  <td className={tdClass}>
                    {r.photoPath && (
                      <a
                        href={`/admin/waste/photo/${r.id}`}
                        target="_blank"
                        rel="noopener"
                        className="text-sm font-semibold underline"
                      >
                        شوف
                      </a>
                    )}
                  </td>
                  <td className={tdClass}>
                    <VoidButton
                      kind="waste"
                      id={r.id}
                      label="إلغاء"
                      title="إلغاء التالف"
                      explanation={`${r.productName} · ${formatQuantityCompact(r.qtyPieces, r.piecesPerCake)} · ${r.locationName}. الكمية بترجع للستوك، وإذا في جرد بعده بتطلع ناقصة عليه. التالف بيختفي من التقارير، والإلغاء بينسجل بسجل التعديلات.`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
