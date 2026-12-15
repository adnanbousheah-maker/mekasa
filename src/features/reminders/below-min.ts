/** صف من v_below_min مع اسم الموقع والصنف. */
export type BelowMinRow = {
  location_id: string | null;
  product_id: string | null;
  location: { name: string; kind: string };
  product: { name_en: string };
};

export type BelowMinLocation = {
  name: string;
  kind: string;
  /** كل الأصناف اللي تحت الحد هلا. */
  products: string[];
  /** الأصناف اللي ما انبعتلها إشعار اليوم. */
  newIds: string[];
};

/** بيجمّع الأصناف حسب الموقع، وبيعلّم اللي لسا ما انبعت عنها (`already` = "موقع:صنف"). */
export function groupBelowMin(rows: BelowMinRow[], already: Set<string>): Map<string, BelowMinLocation> {
  const out = new Map<string, BelowMinLocation>();
  for (const row of rows) {
    if (!row.location_id || !row.product_id) continue;
    const entry = out.get(row.location_id) ?? {
      name: row.location.name,
      kind: row.location.kind,
      products: [],
      newIds: [],
    };
    entry.products.push(row.product.name_en);
    if (!already.has(`${row.location_id}:${row.product_id}`)) entry.newIds.push(row.product_id);
    out.set(row.location_id, entry);
  }
  return out;
}

/** أقصى عدد أسماء بنص الإشعار؛ الباقي "و X كمان". */
const MAX_NAMES = 8;

export function belowMinBody(place: string, products: string[]): string {
  const shown = products.slice(0, MAX_NAMES).join("، ");
  const rest = products.length - MAX_NAMES;
  const list = rest > 0 ? `${shown} و${rest} كمان` : shown;
  return products.length === 1
    ? `${place}: ${list} قلّ عن الحد الأدنى.`
    : `${place}: ${products.length} أصناف تحت الحد الأدنى: ${list}.`;
}
