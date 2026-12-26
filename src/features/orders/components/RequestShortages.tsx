import { ProductName } from "@/components/ui/ProductName";
import { itemsPhrase, requestShortages } from "@/features/orders/logic";
import type { DispatchDoc, RequestDoc } from "@/features/orders/queries";
import { formatQuantity, unitOf } from "@/lib/units";

/**
 * نواقص الطلبية للفرع (26 ديسمبر): اللي انطلب وما طلع من المصنع، بدون ما الموظف يقارن صنف صنف.
 * أزرق لأنها معلومة (طلب مقابل إخراج)، مش مشكلة استلام.
 */
export function RequestShortages({
  request: r,
  dispatches,
  open,
}: {
  request: RequestDoc;
  // إخراجات هالطلب (بدون الملغي)
  dispatches: DispatchDoc[];
  open: boolean;
}) {
  if (r.status === "cancelled") return null;
  const missing = requestShortages(
    r.lines,
    dispatches.filter((d) => d.requestId === r.id).flatMap((d) => d.lines),
  );
  if (missing.length === 0) return null;
  const amount = (pieces: number, l: RequestDoc["lines"][number]) =>
    l.kind === "sauce" || l.unit
      ? `${pieces} ${unitOf(l)}`
      : r.isPackaging
        ? `${pieces} حبة`
        : formatQuantity(pieces, l.piecesPerCake, null, l.wholeUnit);

  return (
    <details open={open} className="rounded-xl border border-info bg-info-soft text-sm">
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 px-3 font-semibold text-info-text">
        <span>نواقص الطلبية: {itemsPhrase(missing.length)}</span>
        <span className="text-xs font-normal underline">اعرض أو خبّي</span>
      </summary>
      <p className="px-3 pb-2 text-info-text">
        {r.status === "partial" ? "لسا ما طلعوا، وممكن يطلعوا بدفعة ثانية." : "انطلبوا وما طلعوا مع الطلبية."}
      </p>
      <ul aria-label="نواقص الطلبية" className="flex flex-col rounded-b-xl bg-surface">
        {missing.map((l) => (
          <li
            key={l.lineId}
            className="flex items-center justify-between gap-3 border-t border-line px-3 py-2"
          >
            <span className="flex min-w-0 flex-col">
              <ProductName name={l.productName} className="font-semibold" />
              <span className="text-xs text-muted">
                طلبت {amount(l.qtyPieces, l)}
                {l.dispatchedPieces > 0 && ` · طلع ${amount(l.dispatchedPieces, l)}`}
              </span>
            </span>
            <span className="shrink-0 font-bold text-info-text">
              {l.dispatchedPieces > 0 ? `ناقص ${amount(l.missingPieces, l)}` : "ما طلع منه"}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
