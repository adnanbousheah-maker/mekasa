import Image from "next/image";
import { ProductName } from "@/components/ui/ProductName";
import { formatDateTime } from "@/lib/time";
import { formatQuantity, SAUCE_UNIT } from "@/lib/units";
import { moldPhrase, moldTotal } from "../molds";
import { docAmount } from "../differences";
import { itemsPhrase } from "../logic";
import type { DispatchDoc, RequestDoc } from "../queries";

/** رقم قصير للإخراج على الورقة (أول 6 حروف). */
const sheetNumber = (id: string) => id.slice(0, 6).toUpperCase();

/**
 * ورقة الإخراج للسائق: اللي طلع فعلاً من المصنع لفرع (مش اللي انطلب)، مع خانة ✓ للفرع
 * وتوقيعين. كل ورقة بصفحة لحالها بالطباعة، وواضحة بصورة الجوال.
 */
export function DispatchSheet({
  dispatch,
  trip,
  letters,
  missing = [],
}: {
  dispatch: DispatchDoc;
  trip?: number;
  // حروف الطلب (بتطلع مع أول دفعة)
  letters?: string | null;
  // نواقص الطلبية لحد هالإخراج (27 ديسمبر)
  missing?: (RequestDoc["lines"][number] & { missingPieces: number })[];
}) {
  const lines = dispatch.lines.filter((l) => l.qtyPieces > 0);
  const molds = moldTotal(lines.map((l) => ({ qtyPieces: l.qtyPieces, product: l })));
  return (
    <article
      aria-label={`ورقة إخراج فرع ${dispatch.toName}`}
      className="flex break-inside-avoid flex-col gap-3 rounded-2xl border border-line bg-surface p-4 print:break-after-page print:rounded-none print:border-0 print:p-0"
    >
      <header className="flex items-start justify-between gap-3 border-b-2 border-ink pb-3">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted">ورقة إخراج من {dispatch.fromName}</span>
          <h2 className="text-2xl font-bold">فرع {dispatch.toName}</h2>
          <span className="text-[15px]">
            {formatDateTime(new Date(dispatch.dispatchedAt))}
            {trip ? ` · الدفعة ${trip}` : ""}
          </span>
        </div>
        <Image src="/logo.png" alt="ميكاسا" width={72} height={72} className="h-14 w-auto" />
      </header>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted">رقم الإخراج</dt>
        <dd className="font-semibold" dir="ltr">
          {sheetNumber(dispatch.id)}
        </dd>
        <dt className="text-muted">طلّعها</dt>
        <dd className="font-semibold">{dispatch.dispatchedBy || "—"}</dd>
        <dt className="text-muted">السائق</dt>
        <dd className="font-semibold">{dispatch.driverName || "……………………"}</dd>
      </dl>

      <table className="w-full border-collapse text-[15px]">
        <thead>
          <tr className="border-y-2 border-ink">
            <th scope="col" className="w-8 py-2 text-right font-semibold">
              #
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              الصنف
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              الكمية
            </th>
            <th scope="col" className="w-14 py-2 text-center font-semibold">
              وصل ✓
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={l.lineId} className="border-b border-line print:border-print-rule">
              <td className="py-2 text-muted">{i + 1}</td>
              <td className="py-2 font-semibold">
                <ProductName name={l.productName} />
              </td>
              <td className="py-2 font-bold">
                {formatQuantity(
                  l.qtyPieces,
                  l.piecesPerCake,
                  l.unit ?? (l.kind === "sauce" ? SAUCE_UNIT : null),
                  l.wholeUnit,
                )}
              </td>
              <td className="py-2">
                <span aria-hidden className="mx-auto block size-6 rounded border-2 border-ink" />
              </td>
            </tr>
          ))}
          {letters && (
            <tr className="border-b border-line print:border-print-rule">
              <td className="py-2 text-muted">{lines.length + 1}</td>
              <td className="py-2 font-semibold">حروف</td>
              <td dir="ltr" className="py-2 text-right font-latin font-bold tracking-widest">
                {letters.split("").join(" ")}
              </td>
              <td className="py-2">
                <span aria-hidden className="mx-auto block size-6 rounded border-2 border-ink" />
              </td>
            </tr>
          )}
        </tbody>
        {molds.cakes + molds.pieces > 0 && (
          <tfoot>
            <tr className="border-b-2 border-ink">
              <td />
              <th scope="row" className="py-2.5 text-right font-bold">
                مجموع القوالب
              </th>
              <td colSpan={2} className="py-2.5 text-lg font-bold">
                {moldPhrase(molds)}
              </td>
            </tr>
          </tfoot>
        )}
      </table>
      <p className="text-sm text-muted">
        {lines.length} {lines.length === 1 ? "صنف" : lines.length === 2 ? "صنفين" : "أصناف"}. هاد اللي طلع
        فعلاً بهالسيارة.
      </p>

      {missing.length > 0 && (
        <section
          aria-label="نواقص الطلبية"
          className="flex break-inside-avoid flex-col gap-1 rounded-xl border-2 border-dashed border-ink p-3"
        >
          <h3 className="font-bold">نواقص الطلبية: {itemsPhrase(missing.length)}</h3>
          <p className="text-sm text-muted">انطلبوا وما طلعوا بهالسيارة.</p>
          <ul className="grid grid-cols-1 gap-x-6 text-[15px] print:grid-cols-2">
            {missing.map((l) => (
              <li
                key={l.lineId}
                className="flex items-baseline justify-between gap-3 border-b border-line py-1 print:border-print-rule"
              >
                <ProductName name={l.productName} />
                <span className="shrink-0 font-bold">{docAmount(l.missingPieces, l)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-4 grid grid-cols-2 gap-6 text-sm">
        <div className="flex flex-col gap-8">
          <span>توقيع السائق</span>
          <span className="border-b border-ink" />
        </div>
        <div className="flex flex-col gap-8">
          <span>توقيع المستلم بالفرع</span>
          <span className="border-b border-ink" />
        </div>
      </div>
    </article>
  );
}
