import { FilterForm } from "@/features/admin/components/FilterForm";
import { belowPar, matches, param, toQuery } from "@/features/reports/filters";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { ProductName } from "@/components/ui/ProductName";
import {
  ExportButton,
  FilterLinks,
  PageHeader,
  tableClass,
  tdClass,
  theadRowClass,
  thClass,
} from "@/features/admin/components/AdminBits";
import { addDays } from "@/features/reports/format";
import {
  consumptionSince,
  listReportLocations,
  listReportProducts,
  parLevels,
  stockByProduct,
} from "@/features/reports/queries";
import { formatQuantityCompact } from "@/lib/units";
import { businessDate, countDay } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// design/admin/AdminStock.dc.html
export default function StockPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Stock searchParams={searchParams} />
    </Suspense>
  );
}

async function Stock({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  // التاريخ لكل طلب (cacheComponents)
  await connection();
  const view = params.view === "use" ? "use" : "stock";
  const q = param(params, "q").slice(0, 60);
  const low = view === "stock" && param(params, "low") === "1";
  const today = businessDate(new Date());

  const [locations, products, stock, par, use] = await Promise.all([
    listReportLocations(),
    listReportProducts(),
    stockByProduct(),
    parLevels(),
    consumptionSince(addDays(countDay(new Date()), -6)),
  ]);
  const columns = view === "use" ? locations.filter((l) => l.kind === "branch") : locations;
  const source = view === "use" ? use : stock;
  const rows = products.filter(
    (p) =>
      (p.isActive || source.has(p.id)) &&
      matches(q, p.nameEn) &&
      (!low || belowPar(p.id, stock, par, locations)),
  );
  const href = (v: string) => `/admin/stock?${toQuery({ view: v, q, low: v === "stock" && low })}`;
  const query = toQuery({ view, q, low });

  return (
    <>
      <PageHeader
        title="الستوك والاستهلاك"
        subtitle="حسب آخر جرد بكل موقع، مع الحركات اللي صارت بعده"
        actions={<ExportButton href={`/admin/export/stock?${query}`} />}
      />
      <div className="flex flex-wrap items-center gap-3">
        <FilterLinks
          label="طريقة العرض"
          current={view}
          hrefFor={href}
          options={[
            { value: "stock", label: "الكمية الحالية" },
            { value: "use", label: "استهلاك آخر 7 أيام" },
          ]}
        />

        <span className="flex flex-wrap items-center gap-3 text-[13px] text-muted">
          <span>ك = كيكة · ق = قطعة</span>
          {view === "stock" && (
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-warn" aria-hidden="true" />
              تحت الحد المطلوب
            </span>
          )}
        </span>
      </div>

      <FilterForm
        action="/admin/stock"
        hidden={{ view }}
        resetHref={`/admin/stock?view=${view}`}
        fields={[
          { kind: "text", name: "q", label: "الصنف", value: q, placeholder: "دوّر على صنف" },
          ...(view === "stock"
            ? [
                {
                  kind: "check" as const,
                  name: "low",
                  label: "تحت الحد المطلوب بفرع واحد على الأقل",
                  value: low,
                },
              ]
            : []),
        ]}
        count={{ shown: rows.length, total: products.filter((p) => p.isActive || source.has(p.id)).length }}
      />
      {/* الجوال: كرت لكل صنف بدل الجدول العريض */}
      <ul aria-label="الأصناف" className="flex flex-col gap-2.5 md:hidden">
        {rows.length === 0 && (
          <li className="rounded-2xl border border-line bg-surface px-4 py-6 text-center text-muted">
            ما في أصناف.
          </li>
        )}
        {rows.map((p) => {
          const byLocation = source.get(p.id);
          const total = columns.reduce((s, l) => s + (byLocation?.get(l.id) ?? 0), 0);
          return (
            <li key={p.id} className="rounded-2xl border border-line bg-surface px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <ProductName name={p.nameEn} className="font-semibold" />
                <span className="text-sm font-semibold tabular-nums">
                  {view === "use" ? "الأسبوع: " : "المجموع: "}
                  {formatQuantityCompact(total, p.piecesPerCake)}
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                {columns.map((l) => {
                  const qty = byLocation?.get(l.id) ?? 0;
                  const target = par.get(p.id)?.get(l.id);
                  const low = view === "stock" && l.kind === "branch" && target !== undefined && qty < target;
                  return (
                    <div key={l.id} className="flex justify-between gap-2 border-t border-line-soft pt-1">
                      <dt className="text-muted">{l.name}</dt>
                      <dd
                        className={`inline-flex items-center gap-1.5 tabular-nums ${qty < 0 ? "text-danger" : ""}`}
                      >
                        {low && (
                          <span className="size-2 rounded-full bg-warn" aria-label="تحت الحد المطلوب" />
                        )}
                        {qty === 0 ? (
                          <span className="text-line-strong">—</span>
                        ) : (
                          formatQuantityCompact(qty, p.piecesPerCake)
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
        <table className={`${tableClass} min-w-[720px]`}>
          <thead>
            <tr className={theadRowClass}>
              <th scope="col" className={thClass}>
                الصنف
              </th>
              {columns.map((l) => (
                <th key={l.id} scope="col" className={`${thClass} text-center`}>
                  {l.name}
                </th>
              ))}
              <th scope="col" className={`${thClass} text-center`}>
                {view === "use" ? "مجموع الأسبوع" : "المجموع"}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 2} className="px-4 py-8 text-center text-muted">
                  ما في أصناف.
                </td>
              </tr>
            )}
            {rows.map((p) => {
              const byLocation = source.get(p.id);
              const total = columns.reduce((s, l) => s + (byLocation?.get(l.id) ?? 0), 0);
              return (
                <tr key={p.id} className="border-t border-line-soft">
                  <th scope="row" className={`${tdClass} text-right font-semibold`}>
                    <ProductName name={p.nameEn} />
                  </th>
                  {columns.map((l) => {
                    const qty = byLocation?.get(l.id) ?? 0;
                    const target = par.get(p.id)?.get(l.id);
                    const low =
                      view === "stock" && l.kind === "branch" && target !== undefined && qty < target;
                    return (
                      <td
                        key={l.id}
                        className={`${tdClass} text-center tabular-nums ${qty < 0 ? "text-danger" : ""}`}
                        aria-label={low ? "تحت الحد المطلوب" : undefined}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {low && <span className="size-2 rounded-full bg-warn" aria-hidden="true" />}
                          {qty === 0 ? (
                            <span className="text-line-strong">—</span>
                          ) : (
                            formatQuantityCompact(qty, p.piecesPerCake)
                          )}
                        </span>
                      </td>
                    );
                  })}
                  <td className={`${tdClass} text-center font-semibold tabular-nums`}>
                    {formatQuantityCompact(total, p.piecesPerCake)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] leading-relaxed text-muted">
        الاستهلاك = الجرد السابق + المستلم − اللي طلع − التالف − الجرد الحالي. هو مش مبيعات: فيه كمان أي تالف
        ما انسجل. بعد الربط مع نقطة البيع بيطلع الفرق غير المفسّر.
      </p>
    </>
  );
}
