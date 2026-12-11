// تقرير استلامات المواد الأولية (10 ديسمبر): الأسطر بتتجمّع لاستلامات (نفس الوقت ونفس الموظف ونفس
// الفاتورة = استلام واحد من `record_raw_receipt`)، وملخص حسب الموظف وحسب المادة.

export interface ReceiptLineInput {
  id: number;
  at: string;
  day: string;
  materialId: string;
  materialName: string;
  baseUnit: string;
  qtyBase: number;
  enteredQty: number | null;
  unitName: string | null;
  supplierName: string | null;
  invoicePath: string | null;
  byId: string | null;
  by: string;
  // على أمر شراء (11 ديسمبر)
  orderNumber?: string | null;
}

export interface Delivery {
  key: string;
  at: string;
  day: string;
  byId: string | null;
  by: string;
  supplierName: string | null;
  // رقم حركة فيها الفاتورة (للرابط)، أو null = بدون فاتورة
  invoiceMovementId: number | null;
  orderNumber: string | null;
  lines: ReceiptLineInput[];
}

export type InvoiceFilter = "all" | "with" | "without";
export type OrderFilter = "all" | "with" | "without";

export interface ReceiptFilters {
  by: string;
  invoice: InvoiceFilter;
  supplier: string;
  order: OrderFilter;
}

export function parseReceiptFilters(params: Record<string, string | string[] | undefined>): ReceiptFilters {
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
  const inv = one(params.inv);
  const po = one(params.po);
  return {
    by: one(params.by).slice(0, 64),
    invoice: inv === "with" || inv === "without" ? inv : "all",
    supplier: one(params.sup).slice(0, 80),
    order: po === "with" || po === "without" ? po : "all",
  };
}

/** الأسطر (الأحدث أول) ← استلامات بنفس الترتيب. */
export function groupDeliveries(lines: ReceiptLineInput[]): Delivery[] {
  const byKey = new Map<string, Delivery>();
  const out: Delivery[] = [];
  for (const l of lines) {
    const key = `${l.at}|${l.byId ?? ""}|${l.invoicePath ?? ""}|${l.supplierName ?? ""}|${l.orderNumber ?? ""}`;
    let d = byKey.get(key);
    if (!d) {
      d = {
        key,
        at: l.at,
        day: l.day,
        byId: l.byId,
        by: l.by,
        supplierName: l.supplierName,
        invoiceMovementId: l.invoicePath ? l.id : null,
        orderNumber: l.orderNumber ?? null,
        lines: [],
      };
      byKey.set(key, d);
      out.push(d);
    }
    d.lines.push(l);
  }
  for (const d of out) d.lines.sort((a, b) => a.materialName.localeCompare(b.materialName, "ar"));
  return out;
}

export function applyReceiptFilters(deliveries: Delivery[], f: ReceiptFilters): Delivery[] {
  return deliveries.filter(
    (d) =>
      (!f.by || d.byId === f.by) &&
      (f.invoice === "all" || (f.invoice === "with") === (d.invoiceMovementId !== null)) &&
      (!f.supplier || (f.supplier === "-" ? !d.supplierName : d.supplierName === f.supplier)) &&
      (f.order === "all" || (f.order === "with") === (d.orderNumber !== null)),
  );
}

export interface StaffSummary {
  byId: string | null;
  by: string;
  deliveries: number;
  withInvoice: number;
  withoutInvoice: number;
  lines: number;
}

export function summarizeByStaff(deliveries: Delivery[]): StaffSummary[] {
  const map = new Map<string, StaffSummary>();
  for (const d of deliveries) {
    const k = d.byId ?? "";
    let s = map.get(k);
    if (!s) {
      s = {
        byId: d.byId,
        by: d.by || "غير معروف",
        deliveries: 0,
        withInvoice: 0,
        withoutInvoice: 0,
        lines: 0,
      };
      map.set(k, s);
    }
    s.deliveries += 1;
    s.lines += d.lines.length;
    if (d.invoiceMovementId !== null) s.withInvoice += 1;
    else s.withoutInvoice += 1;
  }
  return [...map.values()].sort((a, b) => b.deliveries - a.deliveries || a.by.localeCompare(b.by, "ar"));
}

export interface MaterialSummary {
  materialId: string;
  materialName: string;
  baseUnit: string;
  qtyBase: number;
  times: number;
  // التعبئة إذا كل الاستلامات بنفس التعبئة (مثلاً كرتونة)
  packs: { unitName: string; count: number } | null;
}

export function summarizeByMaterial(deliveries: Delivery[]): MaterialSummary[] {
  const map = new Map<string, MaterialSummary & { unitNames: Set<string>; packCount: number }>();
  for (const l of deliveries.flatMap((d) => d.lines)) {
    let m = map.get(l.materialId);
    if (!m) {
      m = {
        materialId: l.materialId,
        materialName: l.materialName,
        baseUnit: l.baseUnit,
        qtyBase: 0,
        times: 0,
        packs: null,
        unitNames: new Set(),
        packCount: 0,
      };
      map.set(l.materialId, m);
    }
    m.qtyBase = Math.round((m.qtyBase + l.qtyBase) * 1000) / 1000;
    m.times += 1;
    m.unitNames.add(l.unitName ?? "");
    m.packCount += l.enteredQty ?? 0;
  }
  return [...map.values()]
    .map(({ unitNames, packCount, ...m }) => {
      const [only] = [...unitNames];
      return {
        ...m,
        packs:
          unitNames.size === 1 && only
            ? { unitName: only, count: Math.round(packCount * 1000) / 1000 }
            : null,
      };
    })
    .sort((a, b) => a.materialName.localeCompare(b.materialName, "ar"));
}

/** "6 كرتونة (1080 حبة)" أو بالوحدة الأساسية. */
export function lineAmount(l: {
  enteredQty: number | null;
  unitName: string | null;
  qtyBase: number;
  baseUnit: string;
}): string {
  const base = `${Math.round(l.qtyBase * 1000) / 1000} ${l.baseUnit}`;
  return l.enteredQty && l.unitName
    ? `${Math.round(l.enteredQty * 1000) / 1000} ${l.unitName} (${base})`
    : base;
}
