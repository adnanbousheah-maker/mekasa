import Link from "next/link";
import { ProductName } from "@/components/ui/ProductName";
import { PrintButton } from "@/components/ui/PrintButton";
import { formatLongDate } from "@/lib/time";
import { formatQuantity, unitOf } from "@/lib/units";
import { shiftDate, type DayProduct, type DaySummary } from "../day-summary";
import { moldPhrase, moldTotal } from "../molds";

// الصوصات باللتر
const amount = (pieces: number, p: DayProduct) =>
  p.kind === "sauce" || p.unit
    ? `${pieces} ${unitOf(p)}`
    : formatQuantity(pieces, p.piecesPerCake, null, p.wholeUnit);

type Props = { summary: DaySummary; date: string; today: string; basePath: string; exportHref?: string };

/** طلبيات يوم من المصنع مجمّعة حسب الصنف، للإنتاج. بتنطبع على ورقة وحدة. */
export function DaySummaryTable({ summary, date, today, basePath, exportHref }: Props) {
  const { branches, rows } = summary;
  const all = summary.all ?? false;
  const href = (d: string) => `${basePath}?date=${d}`;
  // مجموع القوالب لكل فرع وللكل (18 ديسمبر: مشان الإنتاج يعرف كم قالب)
  const molds = (pick: (r: DaySummary["rows"][number]) => number | undefined) =>
    moldTotal(rows.map((r) => ({ qtyPieces: pick(r) ?? 0, product: r.product })));
  const allMolds = molds((r) => r.total);
  return (
    <section aria-label="مجموع طلبات اليوم" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-2">
          <Link
            href={href(shiftDate(date, -1))}
            className="flex h-11 items-center rounded-xl border border-line-strong bg-surface px-3"
          >
            → اليوم اللي قبل
          </Link>
          {date !== today && (
            <Link
              href={href(shiftDate(date, 1))}
              className="flex h-11 items-center rounded-xl border border-line-strong bg-surface px-3"
            >
              اللي بعده ←
            </Link>
          )}
        </div>
        <div className="flex items-center gap-2">
          {exportHref && (
            <a
              href={exportHref}
              download
              className="flex h-12 items-center rounded-xl border border-line-strong bg-surface px-4 font-semibold"
            >
              Excel
            </a>
          )}
          <PrintButton label="اطبع للإنتاج" />
        </div>
      </div>

      <h2 className="text-lg font-bold">
        {all ? "طلبات" : "الباقي من طلبات"} {formatLongDate(date)}
        {date === today ? " (اليوم)" : ""} · {summary.requests} {summary.requests === 1 ? "طلب" : "طلبات"}
      </h2>
      <p className="text-sm text-muted print:hidden">
        {all
          ? "كل اللي طلبته الفروع من المصنع بهاليوم (بدون الملغي)، زي ما طلبوه، حتى اللي طلع."
          : "اللي لسا ما طلع من طلبات الفروع بهاليوم. الطلب اللي طلع كله مش هون، واللي طلع جزء منه بيبين الباقي بس."}
        {!all && summary.hidden
          ? ` (${summary.hidden} ${summary.hidden === 1 ? "طلب طلع وانشال" : "طلبات طلعت وانشالت"})`
          : ""}
      </p>

      {summary.repeated && summary.repeated.length > 0 && (
        <p role="note" className="rounded-xl bg-warn-soft px-3 py-2.5 text-sm text-warn-text print:hidden">
          <span className="font-semibold">انتبه: </span>
          {summary.repeated.map((b) => `${b.name} بعت ${b.count} طلبات`).join("، ")} بهاليوم، والأرقام هون
          مجموعهم. إذا في طلب مكرر، احذفه من صفحة الطلب والإخراج.
        </p>
      )}
      {rows.length === 0 ? (
        <p className="text-muted">{all ? "ما في طلبات بهاليوم." : "ما ضل شي ما طلع من طلبات هاليوم."}</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface print:overflow-visible print:border-ink">
          <table className="w-full min-w-[420px] border-collapse text-sm print:text-[13px]">
            <thead>
              <tr className="bg-table-head text-table-head-text">
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                  الصنف
                </th>
                {branches.map((b) => (
                  <th key={b.id} scope="col" className="px-3 py-2.5 font-semibold">
                    {b.name}
                  </th>
                ))}
                <th scope="col" className="bg-quiet-strong px-3 py-2.5 font-bold text-ink">
                  المجموع
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => [
                // عنوان لكل تصنيف (2 ديسمبر: الكيك مع بعض، الكبّات مع بعض، الصوصات…)
                ...(r.product.category && r.product.category !== rows[i - 1]?.product.category
                  ? [
                      <tr key={`cat-${r.product.id}`} className="border-t border-line bg-quiet">
                        <th
                          scope="colgroup"
                          colSpan={branches.length + 2}
                          className="px-3 py-1.5 text-right text-[13px] font-bold"
                        >
                          {r.product.category}
                        </th>
                      </tr>,
                    ]
                  : []),
                <tr key={r.product.id} className="border-t border-line-soft">
                  <th scope="row" className="px-3 py-2 text-right font-semibold">
                    <ProductName name={r.product.nameEn} />
                  </th>
                  {branches.map((b) => {
                    const q = r.byBranch.get(b.id);
                    return (
                      <td key={b.id} className="px-3 py-2 text-center tabular-nums">
                        {q ? amount(q, r.product) : "—"}
                      </td>
                    );
                  })}
                  <td className="bg-quiet px-3 py-2 text-center font-bold tabular-nums">
                    {amount(r.total, r.product)}
                  </td>
                </tr>,
              ])}
            </tbody>
            {allMolds.cakes + allMolds.pieces > 0 && (
              <tfoot>
                <tr className="border-t-2 border-ink">
                  <th scope="row" className="px-3 py-2.5 text-right font-bold">
                    مجموع القوالب
                  </th>
                  {branches.map((b) => (
                    <td key={b.id} className="px-3 py-2.5 text-center font-bold tabular-nums">
                      {moldPhrase(molds((r) => r.byBranch.get(b.id)))}
                    </td>
                  ))}
                  <td className="bg-quiet-strong px-3 py-2.5 text-center text-base font-bold tabular-nums">
                    {moldPhrase(allMolds)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {summary.letters && summary.letters.length > 0 && (
        <section aria-label="الحروف" className="flex flex-col gap-2">
          <h3 className="text-base font-bold">الحروف</h3>
          <ul className="flex flex-col gap-1.5">
            {summary.letters.map((l, i) => (
              <li
                key={i}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2 print:border-ink"
              >
                <span className="font-semibold">{l.name}</span>
                <span dir="ltr" className="font-latin text-lg font-semibold tracking-widest">
                  {l.letters.split("").join(" ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
