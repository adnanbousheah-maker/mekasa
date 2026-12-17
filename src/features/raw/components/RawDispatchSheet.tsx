import Image from "next/image";
import { formatDateTime } from "@/lib/time";
import { packAmount } from "../logic";
import type { RawRequestDoc } from "../queries";

/** رقم قصير للطلب على الورقة (أول 6 حروف). */
const sheetNumber = (id: string) => id.slice(0, 6).toUpperCase();

/**
 * ورقة إخراج المواد الخام لفرع (18 ديسمبر): نفس ورقة إخراج الأصناف، بس للمواد اللي طلعت فعلاً
 * من طلب مواد الفرع (كاكاو، حليب…)، مع خانة ✓ وتوقيعين. كل ورقة بصفحة لحالها بالطباعة.
 */
export function RawDispatchSheet({ request }: { request: RawRequestDoc }) {
  const lines = request.lines.filter((l) => (l.sent ?? 0) > 0);
  return (
    <article
      aria-label={`ورقة إخراج مواد خام فرع ${request.branchName}`}
      className="flex break-inside-avoid flex-col gap-3 rounded-2xl border border-line bg-surface p-4 print:break-after-page print:rounded-none print:border-0 print:p-0"
    >
      <header className="flex items-start justify-between gap-3 border-b-2 border-ink pb-3">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted">ورقة إخراج مواد خام من المصنع</span>
          <h2 className="text-2xl font-bold">فرع {request.branchName}</h2>
          <span className="text-[15px]">
            {formatDateTime(new Date(request.closedAt ?? request.requestedAt))}
          </span>
        </div>
        <Image src="/logo.png" alt="ميكاسا" width={72} height={72} className="h-14 w-auto" />
      </header>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted">رقم الطلب</dt>
        <dd className="font-semibold" dir="ltr">
          {sheetNumber(request.id)}
        </dd>
        <dt className="text-muted">طلّعها</dt>
        <dd className="font-semibold">{request.closedBy || "—"}</dd>
        <dt className="text-muted">السائق</dt>
        <dd className="font-semibold">……………………</dd>
      </dl>

      <table className="w-full border-collapse text-[15px]">
        <thead>
          <tr className="border-y-2 border-ink">
            <th scope="col" className="w-8 py-2 text-right font-semibold">
              #
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              المادة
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
            <tr key={l.id} className="border-b border-line print:border-print-rule">
              <td className="py-2 text-muted">{i + 1}</td>
              <td className="py-2 font-semibold">{l.materialName}</td>
              <td className="py-2 font-bold">{packAmount(l.sent ?? 0, l.baseUnit, l.orderUnit)}</td>
              <td className="py-2">
                <span aria-hidden className="mx-auto block size-6 rounded border-2 border-ink" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-muted">
        {lines.length} {lines.length === 1 ? "مادة" : lines.length === 2 ? "مادتين" : "مواد"}. هاد اللي طلع
        فعلاً من طلب المواد الخام.
      </p>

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
