import { formatQuantity, unitOf } from "@/lib/units";
import type { DayProduct } from "./day-summary";
import type { DispatchDoc } from "./queries";

// فروقات الاستلام (27 ديسمبر): الفرق مش دايماً تالف. ممكن فرع ثاني استلمها، أو ما طلعت أصلاً.

type Line = DispatchDoc["lines"][number];

/** كمية سطر مستند بكلام مفهوم: كيكات وقطع، لتر للصوص، وحبة للتغليف. */
export function docAmount(
  pieces: number,
  l: Pick<Line, "kind" | "unit" | "piecesPerCake" | "wholeUnit">,
  isPackaging = false,
): string {
  if (l.kind === "sauce" || l.unit) return `${pieces} ${unitOf(l)}`;
  if (isPackaging) return `${pieces} حبة`;
  return formatQuantity(pieces, l.piecesPerCake, null, l.wholeUnit);
}

/** نفس docAmount لصنف بجداول الأيام (متابعة اليوم، خطة الإنتاج، طلبات اليوم). */
export const productAmount = (pieces: number, p: DayProduct): string =>
  docAmount(pieces, {
    kind: p.kind === "sauce" ? "sauce" : "cake",
    unit: p.unit ?? null,
    piecesPerCake: p.piecesPerCake,
    wholeUnit: p.wholeUnit ?? null,
  });

export interface DifferenceItem {
  lineId: string;
  productName: string;
  // ناقص (true) أو وصل زيادة
  short: boolean;
  sent: string;
  got: string;
  diff: string;
  fromName: string;
  toId: string;
  toName: string;
  // المصدر فرع (تحويل): ما بينعرض كفرع ثاني
  fromId: string;
  // الفرق ما بيحرّك ستوك المصدر (الصوصات ما إلها ستوك بالمصنع)
  isSauce: boolean;
  // إرجاع للمصنع: قرار الستوك بيصير بخانة المرتجعات
  isReturn: boolean;
  branchNote: string | null;
  decision: string | null;
  decisionNote: string | null;
}

/** اسم القرار على فرق، أو null إذا لسا مفتوح. */
export function decisionLabel(
  received: { resolution: string | null; resolutionBranch?: string | null },
  short: boolean,
  fromName: string,
): string | null {
  const branch = received.resolutionBranch ?? "فرع ثاني";
  switch (received.resolution) {
    case null:
      return null;
    case "waste":
      return "اعتُمد تالف";
    case "review":
      return "للمراجعة";
    case "other_branch":
      return short ? `استلمها ${branch}` : `جاي من حصة ${branch}`;
    case "not_sent":
      return short ? `ما طلعت من ${fromName}` : `طلعت زيادة من ${fromName}`;
    default:
      return "معتمد";
  }
}

/** كل فروقات الاستلام بهالإخراجات: المفتوحة أول. */
export function differenceItems(dispatches: DispatchDoc[]): DifferenceItem[] {
  return dispatches
    .filter((d) => d.status === "received")
    .flatMap((d) =>
      d.lines.flatMap((l) => {
        const got = l.received;
        if (!got || got.qtyPieces === l.qtyPieces) return [];
        const short = got.qtyPieces < l.qtyPieces;
        return [
          {
            lineId: got.lineId,
            productName: l.productName,
            short,
            sent: docAmount(l.qtyPieces, l, d.isPackaging),
            got: got.qtyPieces === 0 ? "ولا شي" : docAmount(got.qtyPieces, l, d.isPackaging),
            diff: docAmount(Math.abs(l.qtyPieces - got.qtyPieces), l, d.isPackaging),
            fromId: d.fromLocationId,
            fromName: d.fromName,
            toId: d.toLocationId,
            toName: d.toName,
            isSauce: l.kind === "sauce",
            isReturn: d.kind === "return",
            branchNote: got.note,
            decision: decisionLabel(got, short, d.fromName),
            decisionNote: got.resolutionNote,
          },
        ];
      }),
    )
    .sort((a, b) => Number(a.decision !== null) - Number(b.decision !== null));
}
