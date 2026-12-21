import "server-only";
import { requireManager, requireStaff } from "@/features/auth/session";
import { fetchAll } from "@/lib/supabase/paging";
import { createClient } from "@/lib/supabase/server";
import { countDay, countDayStart } from "@/lib/time";
import { addDays } from "@/features/reports/format";
import {
  consumptionBuckets,
  summarizeRawPeriod,
  type RawBucketBy,
  type RawLedgerMove,
  type RawPeriodRow,
} from "./period-report";
import type { OrderUnit } from "./logic";
import type { ReceiptLineInput } from "./receipts-report";

export interface RawMaterialRow {
  categoryId: string | null;
  id: string;
  code: string | null;
  name: string;
  baseUnit: string;
  minQty: number;
  isActive: boolean;
  // الفروع بتطلبها من المصنع (2 ديسمبر)
  branchOrderable: boolean;
  // الفروع بتطلبها بهالتعبئة (8 ديسمبر)، أو null = بالوحدة الأساسية
  branchOrderUnitId: string | null;
  qty: number;
  dailyIssue: number;
  daysLeft: number | null;
  belowMin: boolean;
  units: { id: string; name: string; factor: number }[];
  // مواد بنفس المجموعة بتنعدّ بنفس الكرت جنب بعض (مثلاً قواعد كيك كبير ووسط)
  countGroup: string | null;
  lastReceipt: { at: string; enteredQty: number | null; unitName: string | null; qtyBase: number } | null;
}

/** المواد مع الموجود والصرف اليومي (آخر 14 يوم) وبيكفي كم يوم. RLS: موظفين المصنع والأدمن. */
export async function listRawMaterials(includeInactive = false): Promise<RawMaterialRow[]> {
  await requireStaff();
  const supabase = await createClient();
  let materials = supabase
    .from("raw_materials")
    .select(
      "id, code, name, base_unit, min_qty, is_active, branch_orderable, branch_order_unit_id, category_id, count_group, raw_material_units(id, unit_name, factor_to_base, is_active)",
    )
    .order("sort_order")
    .order("name");
  if (!includeInactive) materials = materials.eq("is_active", true);
  const [{ data, error }, { data: stock }, { data: receipts }] = await Promise.all([
    materials,
    supabase.from("v_raw_stock").select("material_id, qty_base, avg_daily_issue, days_left, below_min"),
    supabase
      .from("raw_movements")
      .select("material_id, occurred_at, entered_qty, qty_base, unit:raw_material_units(unit_name)")
      .eq("movement_type", "receipt")
      .order("occurred_at", { ascending: false })
      .limit(500),
  ]);
  if (error) throw new Error(`Could not load raw materials: ${error.message}`);
  const stockOf = new Map((stock ?? []).map((s) => [s.material_id!, s]));
  return data.map((m) => {
    const s = stockOf.get(m.id);
    const last = (receipts ?? []).find((r) => r.material_id === m.id);
    return {
      id: m.id,
      code: m.code,
      name: m.name,
      categoryId: m.category_id,
      baseUnit: m.base_unit,
      minQty: Number(m.min_qty),
      isActive: m.is_active,
      branchOrderable: m.branch_orderable,
      branchOrderUnitId: m.branch_order_unit_id,
      countGroup: m.count_group,
      qty: Number(s?.qty_base ?? 0),
      dailyIssue: Number(s?.avg_daily_issue ?? 0),
      daysLeft: s?.days_left ?? null,
      belowMin: s?.below_min ?? Number(m.min_qty) > 0,
      units: m.raw_material_units
        .filter((u) => u.is_active)
        .map((u) => ({
          id: u.id,
          name: u.unit_name,
          factor: Number(u.factor_to_base),
        })),
      lastReceipt: last
        ? {
            at: last.occurred_at,
            enteredQty: last.entered_qty === null ? null : Number(last.entered_qty),
            unitName: last.unit?.unit_name ?? null,
            qtyBase: Number(last.qty_base),
          }
        : null,
    };
  });
}

export interface RawMove {
  id: number;
  at: string;
  kind: "opening_balance" | "receipt" | "issue" | "count_adjustment" | "admin_correction";
  materialName: string;
  baseUnit: string;
  qtyBase: number;
  enteredQty: number | null;
  unitName: string | null;
  supplierName: string | null;
  hasInvoice: boolean;
  invoicePath: string | null;
  by: string;
}

export async function recentRawMoves(limit = 30): Promise<RawMove[]> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("raw_movements")
    .select(
      "id, occurred_at, movement_type, qty_base, entered_qty, supplier_name, invoice_photo_path, created_by, material:raw_materials(name, base_unit), unit:raw_material_units(unit_name), supplier_option:lookup_options(name)",
    )
    .order("occurred_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load raw movements: ${error.message}`);
  const ids = [...new Set(data.map((m) => m.created_by).filter((id): id is string => !!id))];
  const { data: names } = ids.length
    ? await supabase.from("v_staff_names").select("id, full_name").in("id", ids)
    : { data: [] };
  const nameOf = new Map((names ?? []).map((n) => [n.id!, n.full_name!]));
  return data.map((m) => ({
    id: m.id,
    at: m.occurred_at,
    kind: m.movement_type,
    materialName: m.material.name,
    baseUnit: m.material.base_unit,
    qtyBase: Number(m.qty_base),
    enteredQty: m.entered_qty === null ? null : Number(m.entered_qty),
    unitName: m.unit?.unit_name ?? null,
    // اسم المورد الحالي من القائمة (بيتبع إعادة التسمية)
    supplierName: m.supplier_option?.name ?? m.supplier_name,
    hasInvoice: !!m.invoice_photo_path,
    invoicePath: m.invoice_photo_path,
    by: (m.created_by && nameOf.get(m.created_by)) || "",
  }));
}

// ─── جرودات المواد (الأدمن بيصحّح بسبب، 2 ديسمبر) ─────────────────────

export interface RawCountSummary {
  id: string;
  startedAt: string;
  locationName: string;
  countedBy: string;
  lineCount: number;
}

async function staffNames(supabase: Awaited<ReturnType<typeof createClient>>, ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map<string, string>();
  const { data } = await supabase.from("v_staff_names").select("id, full_name").in("id", unique);
  return new Map((data ?? []).map((n) => [n.id!, n.full_name!]));
}

/** آخر جرودات المواد المؤكدة. */
export async function recentRawCounts(limit = 10): Promise<RawCountSummary[]> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("raw_counts")
    .select("id, started_at, counted_by, location:locations(name), raw_count_lines(count)")
    .eq("status", "confirmed")
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load raw counts: ${error.message}`);
  const names = await staffNames(
    supabase,
    data.map((c) => c.counted_by),
  );
  return data.map((c) => ({
    id: c.id,
    startedAt: c.started_at,
    locationName: c.location.name,
    countedBy: names.get(c.counted_by) ?? "",
    lineCount: c.raw_count_lines[0]?.count ?? 0,
  }));
}

export interface RawCountLineRow {
  id: string;
  materialName: string;
  baseUnit: string;
  qtyBase: number;
  enteredQty: number;
  unitId: string | null;
  unitName: string | null;
  // أكثر من تعبئة (مثلاً "كيسين + 3 كيلو"): بيبين المجموع بس
  multiUnit: boolean;
  units: { id: string; name: string; factor: number }[];
}

interface RawCountCorrection {
  id: number;
  at: string;
  by: string;
  reason: string | null;
  materialName: string;
  before: number;
  after: number;
  baseUnit: string;
}

export interface RawCountDetail extends RawCountSummary {
  lines: RawCountLineRow[];
  corrections: RawCountCorrection[];
}

export async function getRawCount(id: string): Promise<RawCountDetail | null> {
  await requireStaff();
  const supabase = await createClient();
  const { data: c, error } = await supabase
    .from("raw_counts")
    .select(
      "id, started_at, counted_by, location:locations(name), raw_count_lines(id, qty_base, entered_qty, entered_unit_id, entered_parts, material:raw_materials(name, base_unit, sort_order, raw_material_units(id, unit_name, factor_to_base, is_active)))",
    )
    .eq("id", id)
    .eq("status", "confirmed")
    .maybeSingle();
  if (error) throw new Error(`Could not load raw count: ${error.message}`);
  if (!c) return null;
  const lineIds = c.raw_count_lines.map((l) => l.id);
  const { data: audit } = lineIds.length
    ? await supabase
        .from("audit_log")
        .select("id, row_id, changed_at, changed_by, reason, old_values, new_values")
        .eq("table_name", "raw_count_lines")
        .in("row_id", lineIds)
        .order("id", { ascending: false })
    : { data: [] };
  const names = await staffNames(supabase, [c.counted_by, ...(audit ?? []).map((a) => a.changed_by ?? "")]);
  const lineById = new Map(c.raw_count_lines.map((l) => [l.id, l]));
  return {
    id: c.id,
    startedAt: c.started_at,
    locationName: c.location.name,
    countedBy: names.get(c.counted_by) ?? "",
    lineCount: c.raw_count_lines.length,
    lines: [...c.raw_count_lines]
      .sort(
        (a, b) =>
          a.material.sort_order - b.material.sort_order || a.material.name.localeCompare(b.material.name),
      )
      .map((l) => {
        const units = l.material.raw_material_units.map((u) => ({
          id: u.id,
          name: u.unit_name,
          factor: Number(u.factor_to_base),
        }));
        return {
          id: l.id,
          materialName: l.material.name,
          baseUnit: l.material.base_unit,
          qtyBase: Number(l.qty_base),
          enteredQty: Number(l.entered_qty),
          unitId: l.entered_unit_id,
          unitName: units.find((u) => u.id === l.entered_unit_id)?.name ?? null,
          multiUnit: l.entered_parts !== null,
          units: l.material.raw_material_units
            .filter((u) => u.is_active || u.id === l.entered_unit_id)
            .map((u) => ({ id: u.id, name: u.unit_name, factor: Number(u.factor_to_base) })),
        };
      }),
    corrections: (audit ?? []).map((a) => {
      const line = lineById.get(a.row_id);
      const value = (v: unknown) => Number((v as { qty_base?: number } | null)?.qty_base ?? 0);
      return {
        id: a.id,
        at: a.changed_at,
        by: (a.changed_by && names.get(a.changed_by)) || "",
        reason: a.reason,
        materialName: line?.material.name ?? "",
        before: value(a.old_values),
        after: value(a.new_values),
        baseUnit: line?.material.base_unit ?? "",
      };
    }),
  };
}

// ─── طلب مواد خام من الفروع (2 ديسمبر) ────────────────────────────────

export interface OrderableMaterial {
  id: string;
  name: string;
  baseUnit: string;
  // الفروع بتطلبها بهالتعبئة (عدد كامل)، أو null = بالوحدة الأساسية
  orderUnit: OrderUnit;
}

type UnitRow = { id: string; unit_name: string; factor_to_base: number | string };
const orderUnitOf = (unitId: string | null, units: UnitRow[]): OrderUnit => {
  const u = unitId ? units.find((x) => x.id === unitId) : undefined;
  return u ? { name: u.unit_name, factor: Number(u.factor_to_base) } : null;
};

/** المواد اللي الأدمن فتحها للفروع (`branch_orderable`). */
export async function branchOrderableMaterials(): Promise<OrderableMaterial[]> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("raw_materials")
    .select("id, name, base_unit, branch_order_unit_id, raw_material_units(id, unit_name, factor_to_base)")
    .eq("is_active", true)
    .eq("branch_orderable", true)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(`Could not load orderable materials: ${error.message}`);
  return data.map((m) => ({
    id: m.id,
    name: m.name,
    baseUnit: m.base_unit,
    orderUnit: orderUnitOf(m.branch_order_unit_id, m.raw_material_units),
  }));
}

export interface RawRequestDoc {
  id: string;
  branchName: string;
  status: "sent" | "dispatched" | "cancelled";
  requestedAt: string;
  requestedBy: string;
  closedAt: string | null;
  // مين طلّعها (لورقة الإخراج)
  closedBy: string;
  note: string | null;
  // الاستلام بالفرع (20 ديسمبر). الطلبات اللي طلعت قبلها ما بينطلب منها استلام.
  receiptTracked: boolean;
  receivedAt: string | null;
  receivedBy: string;
  lines: {
    id: string;
    materialName: string;
    baseUnit: string;
    orderUnit: OrderUnit;
    qty: number;
    sent: number | null;
    received: number | null;
  }[];
}

/** طلبات المواد الخام (RLS: الفرع طلباته، والمصنع والإدارة الكل). */
export async function listRawRequests(
  opts: { openOnly?: boolean; limit?: number; dispatchedBetween?: [string, string] } = {},
): Promise<RawRequestDoc[]> {
  await requireStaff();
  const supabase = await createClient();
  let query = supabase
    .from("raw_requests")
    .select(
      "id, status, requested_at, requested_by, closed_at, closed_by, note, receipt_tracked, received_at, received_by, branch:locations!raw_requests_branch_id_fkey(name), raw_request_lines(id, qty_base, sent_qty_base, received_qty_base, material:raw_materials(name, base_unit, branch_order_unit_id, raw_material_units(id, unit_name, factor_to_base)))",
    )
    .order("requested_at", { ascending: false })
    .limit(opts.limit ?? 20);
  if (opts.openOnly) query = query.eq("status", "sent");
  if (opts.dispatchedBetween) {
    query = query
      .eq("status", "dispatched")
      .gte("closed_at", opts.dispatchedBetween[0])
      .lt("closed_at", opts.dispatchedBetween[1]);
  }
  const { data, error } = await query;
  if (error) throw new Error(`Could not load raw requests: ${error.message}`);
  const names = await staffNames(
    supabase,
    data.flatMap((r) => [r.requested_by, r.closed_by, r.received_by].filter((id): id is string => !!id)),
  );
  return data.map((r) => ({
    id: r.id,
    branchName: r.branch.name,
    status: r.status as RawRequestDoc["status"],
    requestedAt: r.requested_at,
    requestedBy: names.get(r.requested_by) ?? "",
    closedAt: r.closed_at,
    closedBy: r.closed_by ? (names.get(r.closed_by) ?? "") : "",
    note: r.note,
    receiptTracked: r.receipt_tracked,
    receivedAt: r.received_at,
    receivedBy: r.received_by ? (names.get(r.received_by) ?? "") : "",
    lines: r.raw_request_lines.map((l) => ({
      id: l.id,
      materialName: l.material.name,
      baseUnit: l.material.base_unit,
      orderUnit: orderUnitOf(l.material.branch_order_unit_id, l.material.raw_material_units),
      qty: Number(l.qty_base),
      sent: l.sent_qty_base === null ? null : Number(l.sent_qty_base),
      received: l.received_qty_base === null ? null : Number(l.received_qty_base),
    })),
  }));
}

// ─── تقرير المواد لفترة: المستلم والاستهلاك من فروقات الجرد (7 ديسمبر) ─────────

export type RawReceiptRow = ReceiptLineInput;

export interface RawPeriodReport {
  materials: { id: string; code: string | null; name: string; baseUnit: string; row: RawPeriodRow }[];
  receipts: RawReceiptRow[];
  // الاستهلاك مقسّم (مادة ← مجموعة ← كمية)، إذا انطلب
  buckets: Map<string, Map<string, number>>;
  // أيام جرد المواد المؤكدة بالفترة
  countDays: string[];
}

type Db = Awaited<ReturnType<typeof createClient>>;

/** كل حركات المواد (صفحات 1000، أعمدة قليلة) مصنّفة بيوم الجرد. */
/**
 * الدفتر لفترة (أيام جرد): الحركات جوا الفترة بس، وكل اللي قبلها مجموع لكل مادة من قاعدة البيانات
 * (`raw_opening_balances`) كحركة وحدة بيوم قبل الفترة. نفس نتيجة قراءة الدفتر كله.
 */
async function rawLedger(supabase: Db, from: string, to: string): Promise<RawLedgerMove[]> {
  const start = countDayStart(from).toISOString();
  const end = countDayStart(addDays(to, 1)).toISOString();
  const [{ data: opening, error: openingError }, moves] = await Promise.all([
    supabase.rpc("raw_opening_balances", { p_before: start }),
    fetchAll(
      (a, b) =>
        supabase
          .from("raw_movements")
          .select("material_id, occurred_at, movement_type, qty_base, raw_request_line_id")
          .gte("occurred_at", start)
          .lt("occurred_at", end)
          .order("id")
          .range(a, b),
      "raw movements",
    ),
  ]);
  if (openingError) throw new Error(`Could not load raw opening balances: ${openingError.message}`);
  const before = addDays(from, -1);
  return [
    ...(opening ?? []).map((o) => ({
      materialId: o.material_id,
      day: before,
      kind: "opening_balance" as const,
      qtyBase: Number(o.qty_base),
      toBranch: false,
    })),
    ...moves.map((m) => ({
      materialId: m.material_id,
      day: countDay(new Date(m.occurred_at)),
      kind: m.movement_type,
      qtyBase: Number(m.qty_base),
      toBranch: m.raw_request_line_id !== null,
    })),
  ];
}

/** الاستلامات من الموردين بالفترة (أيام جرد)، الأحدث أول. استعلام واحد محصور بالفترة. */
async function loadRawReceipts(supabase: Db, from: string, to: string): Promise<RawReceiptRow[]> {
  const rec = await fetchAll(
    (start, end) =>
      supabase
        .from("raw_movements")
        .select(
          "id, occurred_at, material_id, qty_base, entered_qty, supplier_name, invoice_photo_path, created_by, material:raw_materials(name, base_unit), unit:raw_material_units(unit_name), supplier_option:lookup_options(name), order_line:purchase_order_lines(order:purchase_orders(number))",
        )
        .eq("movement_type", "receipt")
        // هامش يوم من الجهتين، والفلترة الدقيقة بيوم الجرد تحت
        .gte("occurred_at", `${from}T00:00:00Z`)
        .lt("occurred_at", `${addDays(to, 1)}T03:00:00Z`)
        .order("occurred_at", { ascending: false })
        .order("id")
        .range(start, end),
    "raw receipts",
  );
  const ids = [...new Set((rec ?? []).map((m) => m.created_by).filter((id): id is string => !!id))];
  const { data: names } = ids.length
    ? await supabase.from("v_staff_names").select("id, full_name").in("id", ids)
    : { data: [] };
  const nameOf = new Map((names ?? []).map((n) => [n.id!, n.full_name!]));
  return (rec ?? [])
    .map((m) => ({
      id: m.id,
      at: m.occurred_at,
      day: countDay(new Date(m.occurred_at)),
      materialId: m.material_id,
      materialName: m.material.name,
      baseUnit: m.material.base_unit,
      qtyBase: Number(m.qty_base),
      enteredQty: m.entered_qty === null ? null : Number(m.entered_qty),
      unitName: m.unit?.unit_name ?? null,
      supplierName: m.supplier_option?.name ?? m.supplier_name,
      invoicePath: m.invoice_photo_path,
      byId: m.created_by,
      by: (m.created_by && nameOf.get(m.created_by)) || "",
      orderNumber: m.order_line?.order.number ?? null,
    }))
    .filter((r) => r.day >= from && r.day <= to);
}

/** تقرير الاستلامات لحاله (بدون قراءة الدفتر كله). */
export async function rawReceiptsReport(from: string, to: string): Promise<RawReceiptRow[]> {
  await requireStaff();
  return loadRawReceipts(await createClient(), from, to);
}

/** المستلم والاستهلاك لفترة، والاستهلاك مقسّم إذا انطلب. */
export async function rawPeriodReport(from: string, to: string, by?: RawBucketBy): Promise<RawPeriodReport> {
  await requireStaff();
  const supabase = await createClient();
  const [all, { data: mats, error: matError }, receipts, { data: counts }] = await Promise.all([
    rawLedger(supabase, from, to),
    supabase
      .from("raw_materials")
      .select("id, code, name, base_unit, is_active")
      .order("sort_order")
      .order("name"),
    loadRawReceipts(supabase, from, to),
    supabase
      .from("raw_counts")
      .select("business_date")
      .eq("status", "confirmed")
      .gte("business_date", from)
      .lte("business_date", to),
  ]);
  if (matError) throw new Error(`Could not load raw materials: ${matError.message}`);
  const rows = summarizeRawPeriod(all, from, to);

  const empty = (id: string): RawPeriodRow => ({
    materialId: id,
    opening: 0,
    received: 0,
    toBranches: 0,
    consumed: 0,
    closing: 0,
  });
  return {
    materials: mats
      .map((m) => ({
        id: m.id,
        code: m.code,
        name: m.name,
        baseUnit: m.base_unit,
        active: m.is_active,
        row: rows.get(m.id) ?? empty(m.id),
      }))
      // الموقوفة بتبين بس إذا إلها حركة أو ستوك
      .filter(
        (m) =>
          m.active || m.row.opening || m.row.received || m.row.consumed || m.row.toBranches || m.row.closing,
      )
      .map((m) => ({ id: m.id, code: m.code, name: m.name, baseUnit: m.baseUnit, row: m.row })),
    receipts,
    buckets: by ? consumptionBuckets(all, from, to, by) : new Map(),
    countDays: [...new Set((counts ?? []).map((c) => c.business_date))].sort(),
  };
}

/** مسار فاتورة استلام (للرابط المؤقت وقت الكبس). */
export async function receiptInvoicePath(movementId: number): Promise<string | null> {
  await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase
    .from("raw_movements")
    .select("invoice_photo_path")
    .eq("id", movementId)
    .eq("movement_type", "receipt")
    .maybeSingle();
  return data?.invoice_photo_path ?? null;
}

export interface RawPrice {
  unitId: string | null;
  unitName: string | null;
  price: number;
  perBase: number;
  setAt: string;
}

/** آخر سعر لكل مادة. للأدمن والمدير العام بس (RLS بترجع فاضي لغيرهم). */
export async function rawPrices(): Promise<Map<string, RawPrice>> {
  await requireManager();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_raw_material_prices")
    .select("material_id, unit_id, unit_name, price, price_per_base, set_at");
  if (error) throw new Error(`Could not load raw prices: ${error.message}`);
  return new Map(
    (data ?? []).map((p) => [
      p.material_id!,
      {
        unitId: p.unit_id,
        unitName: p.unit_name,
        price: Number(p.price),
        perBase: Number(p.price_per_base),
        setAt: p.set_at!,
      },
    ]),
  );
}
