import { countPhrase } from "@/lib/units";

// مجموع القوالب (الكيكات الكاملة) على ورقة الطلبات وورقة الإخراج (18 ديسمبر):
// بس أصناف الكيك اللي إلها كيكة. الكبّات والتيراميسو (قطع بس) والصوصات والبوكسات مش قوالب.

export interface MoldProduct {
  kind?: string;
  piecesPerCake: number | null;
  unit?: string | null;
  wholeUnit?: string | null;
}

export interface MoldTotal {
  cakes: number;
  // القطع الزايدة عن كيكة كاملة (من أصناف القوالب)
  pieces: number;
}

export function isMold(p: MoldProduct): boolean {
  return (p.kind ?? "cake") === "cake" && !!p.piecesPerCake && !p.unit && !p.wholeUnit;
}

/** مجموع القوالب لأسطر (كل سطر كمية صنف بالقطع). */
export function moldTotal(lines: { qtyPieces: number; product: MoldProduct }[]): MoldTotal {
  let cakes = 0;
  let pieces = 0;
  for (const { qtyPieces, product } of lines) {
    if (!isMold(product) || qtyPieces <= 0) continue;
    const ppc = product.piecesPerCake!;
    cakes += Math.floor(qtyPieces / ppc);
    pieces += qtyPieces % ppc;
  }
  return { cakes, pieces };
}

const MOLD_DUAL = "قالبين";

/** "قالب"، "قالبين"، "3 قوالب"، "12 قالب"، ومعها القطع إذا في: "5 قوالب + 4 قطع". */
export function moldPhrase({ cakes, pieces }: MoldTotal): string {
  const lastTwo = cakes % 100;
  const word = cakes === 0 || (lastTwo >= 3 && lastTwo <= 10) ? "قوالب" : "قالب";
  const molds = cakes === 1 ? "قالب" : cakes === 2 ? MOLD_DUAL : `${cakes} ${word}`;
  if (pieces === 0) return molds;
  return `${molds} + ${countPhrase(pieces, "piece")}`;
}
