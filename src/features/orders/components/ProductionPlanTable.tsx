import Image from "next/image";
import Link from "next/link";
import { PrintButton } from "@/components/ui/PrintButton";
import { ProductName } from "@/components/ui/ProductName";
import { businessDate, formatLongDate } from "@/lib/time";
import { shiftDate } from "../day-summary";
import { productAmount as amount } from "../differences";
import { itemsPhrase } from "../logic";
import { moldPhrase, moldTotal } from "../molds";
import type { PlanRow } from "../plan";
import type { ProductionPlan } from "../queries";

type Props = {
  plan: ProductionPlan;
  date: string;
  // آخر يوم إله خطة (بعد 8 المسا = بكرا)
  latest: string;
  now: Date;
  basePath: string;
  exportHref?: string;
};

/** خطة الإنتاج اليومي (27 و28 ديسمبر): الحد الأدنى + نواقص الطلبية − المتبقي بعد الإخراج. بتنطبع ورقة للمصنع. */
export function ProductionPlanTable({ plan, date, latest, now, basePath, exportHref }: Props) {
  const { rows, byBranch, expected, noOrders, recorded, olderOpen } = plan;
  const today = businessDate(now);
  const href = (d: string) => (d === latest ? basePath : `${basePath}?date=${d}`);
  const arrow = "flex h-12 items-center rounded-xl border border-line-strong bg-surface px-3 text-sm";
  const molds = (pick: (r: PlanRow) => number) =>
    moldPhrase(moldTotal(rows.map((r) => ({ qtyPieces: pick(r), product: r.product }))));
  const shortItems = rows.filter((r) => r.short > 0).length;

  return (
    <section aria-label="خطة الإنتاج اليومي" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex gap-2">
          <Link href={href(shiftDate(date, -1))} className={arrow}>
            → اليوم اللي قبل
          </Link>
          {date < latest && (
            <Link href={href(shiftDate(date, 1))} className={arrow}>
              اللي بعده ←
            </Link>
          )}
        </div>
        <div className="flex gap-2">
          {exportHref && (
            <a
              href={exportHref}
              download
              className="flex h-12 items-center rounded-xl border border-line-strong bg-surface px-4 font-semibold"
            >
              Excel
            </a>
          )}
          <PrintButton label="اطبع الخطة" />
        </div>
      </div>

      <header className="flex items-start justify-between gap-3 print:border-b-2 print:border-ink print:pb-2">
        <div className="flex flex-col">
          <span className="hidden text-2xl font-bold print:block">خطة الإنتاج اليومي</span>
          <h2 className="text-lg font-bold">
            {formatLongDate(date)}
            <span className="print:hidden">
              {date === today ? " (اليوم)" : date > today ? " (بكرا)" : ""}
            </span>
          </h2>
          <p className="text-sm text-muted">
            إنتاج اليوم = الحد الأدنى + نواقص الطلبية − المتبقي بعد إخراج الطلبيات
          </p>
        </div>
        <Image
          src="/logo.png"
          alt="ميكاسا"
          width={72}
          height={72}
          className="hidden h-14 w-auto print:block"
        />
      </header>

      {expected && (
        <p role="note" className="rounded-xl bg-info-soft px-3 py-2.5 text-sm text-info-text">
          <span className="font-semibold">نواقص متوقعة: </span>
          في طلبات لسا ما طلعت، فحسبنا اللي الموجود بالمصنع ما بيكفيه، والمتبقي بعد ما تطلع. الأرقام بتتأكد
          بعد إخراج الصبح.
        </p>
      )}
      {noOrders && (
        <p role="note" className="rounded-xl bg-info-soft px-3 py-2.5 text-sm text-info-text">
          لسا ما وصلت طلبيات هاليوم، فالمتبقي هو كل الموجود. الأرقام بتتغير لما الفروع تطلب.
        </p>
      )}
      {olderOpen > 0 && (
        <p role="note" className="rounded-xl bg-warn-soft px-3 py-2.5 text-sm text-warn-text print:hidden">
          <span className="font-semibold">انتبه: </span>
          {olderOpen === 1 ? "في طلب قديم لسا مفتوح" : `في ${olderOpen} طلبات قديمة لسا مفتوحة`} من أيام قبل،
          ونواقصها مش محسوبة هون. طلّعوا الباقي أو سكّروها.
        </p>
      )}

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-dashed p-6 text-center text-muted">
          ما في حد أدنى ولا نواقص لهاليوم.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface print:rounded-none print:border-ink">
          <table aria-label="المطلوب إنتاجه" className="w-full border-collapse text-sm print:text-[13px]">
            <thead>
              <tr className="bg-table-head text-table-head-text">
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                  الصنف
                </th>
                <th scope="col" className="px-1 py-2.5 font-semibold">
                  الحد الأدنى
                </th>
                <th scope="col" className="px-1 py-2.5 font-semibold">
                  النواقص
                </th>
                <th scope="col" className="px-1 py-2.5 font-semibold">
                  المتبقي
                </th>
                <th scope="col" className="bg-quiet-strong px-2 py-2.5 font-bold text-ink">
                  لازم ننتج
                </th>
                <th scope="col" className="hidden w-14 px-2 py-2.5 font-semibold print:table-cell">
                  انعمل ✓
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => [
                ...(r.product.category && r.product.category !== rows[i - 1]?.product.category
                  ? [
                      <tr key={`cat-${r.product.id}`} className="border-t border-line bg-quiet">
                        <th
                          scope="colgroup"
                          colSpan={6}
                          className="px-3 py-1.5 text-right text-[13px] font-bold"
                        >
                          {r.product.category}
                        </th>
                      </tr>,
                    ]
                  : []),
                <tr key={r.product.id} className="border-t border-line-soft print:border-print-rule">
                  <th scope="row" className="px-2 py-2 text-right font-semibold print:py-1">
                    <ProductName name={r.product.nameEn} />
                  </th>
                  <td className="px-1 py-2 text-center tabular-nums print:py-1">
                    {r.min > 0 ? amount(r.min, r.product) : "—"}
                  </td>
                  <td
                    className={`px-1 py-2 text-center tabular-nums print:py-1 ${r.short > 0 ? "font-semibold text-info-text print:text-ink" : ""}`}
                  >
                    {r.short > 0 ? amount(r.short, r.product) : "—"}
                  </td>
                  <td className="px-1 py-2 text-center tabular-nums print:py-1">
                    {r.remaining > 0 ? amount(r.remaining, r.product) : "—"}
                  </td>
                  <td className="bg-quiet px-2 py-2 text-center font-bold tabular-nums print:py-1">
                    {r.plan > 0 ? amount(r.plan, r.product) : <span className="text-ok-text">بيكفي</span>}
                    {recorded && (r.plan > 0 || r.produced > 0) && r.product.kind !== "sauce" && (
                      <span
                        className={`block text-xs font-semibold print:hidden ${r.produced >= r.plan ? "text-ok-text" : "text-warn-text"}`}
                      >
                        {r.produced >= r.plan ? "✓ " : ""}
                        انسجّل {r.produced > 0 ? amount(r.produced, r.product) : "0"}
                      </span>
                    )}
                  </td>
                  <td className="hidden px-2 py-1 print:table-cell">
                    <span aria-hidden className="mx-auto block size-5 rounded border-2 border-ink" />
                  </td>
                </tr>,
              ])}
            </tbody>
            <tfoot className="print:table-row-group">
              <tr className="border-t-2 border-ink">
                <th scope="row" className="px-3 py-2.5 text-right font-bold">
                  مجموع القوالب
                </th>
                <td className="px-1 py-2.5 text-center font-bold">{molds((r) => r.min)}</td>
                <td className="px-1 py-2.5 text-center font-bold">{molds((r) => r.short)}</td>
                <td className="px-1 py-2.5 text-center font-bold">{molds((r) => r.remaining)}</td>
                <td className="bg-quiet-strong px-2 py-2.5 text-center text-base font-bold">
                  {molds((r) => r.plan)}
                </td>
                <td className="hidden print:table-cell" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {rows.length > 0 && (
        <p className="text-sm text-muted">
          المتبقي = كيك الأيام اللي قبل اللي ضل بالمصنع بعد طلعة الصبح، بدون المنتهي وبدون إنتاج اليوم. إذا
          المتبقي أكثر من المطلوب بنكتب &quot;بيكفي&quot;.
        </p>
      )}

      <h2 className="mt-1 text-lg font-bold">
        نواقص الفروع{shortItems > 0 ? `: ${itemsPhrase(shortItems)}` : ""}
      </h2>
      {byBranch.branches.length === 0 ? (
        <p className="rounded-xl bg-ok-soft px-3 py-2.5 text-ok-text">ما في نواقص من طلبية اليوم.</p>
      ) : (
        <>
          <p className="text-sm text-muted">
            اللي ما طلع مع طلبية الصبح، ومعه الطلبات الإضافية بالنهار. بيضلوا هون حتى لو طلعوا بعدين.
          </p>
          <ul className="grid gap-3 md:grid-cols-3 print:grid-cols-3">
            {byBranch.branches.map((b) => (
              <li
                key={b.id}
                aria-label={`نواقص ${b.name}`}
                className="flex break-inside-avoid flex-col rounded-2xl border border-line bg-surface p-4 print:rounded-none print:border-ink print:p-2"
              >
                <h3 className="pb-1 text-[17px] font-bold">فرع {b.name}</h3>
                <ul className="flex flex-col text-sm">
                  {byBranch.rows
                    .filter((r) => r.byBranch.has(b.id))
                    .map((r) => (
                      <li
                        key={r.product.id}
                        className="flex items-baseline justify-between gap-2 border-t border-line py-1.5 print:border-print-rule print:py-0.5"
                      >
                        <ProductName name={r.product.nameEn} />
                        <span className="shrink-0 font-bold">{amount(r.byBranch.get(b.id)!, r.product)}</span>
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
