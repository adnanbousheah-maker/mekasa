import "server-only";
import { requireStaff } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { OrderStatus, Pack, RequestStatus } from "./logic";

type Db = Awaited<ReturnType<typeof createClient>>;

export interface PurchasingSummary {
  shortages: number;
  newRequests: number;
  urgentRequests: number;
  openOrders: number;
  lateOrders: number;
  drafts: number;
  unread: number;
}

/** أرقام رئيسية المشتريات برحلة وحدة (purchasing_summary). */
export async function purchasingSummary(): Promise<PurchasingSummary> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("purchasing_summary");
  if (error) throw new Error(`Could not load the purchasing summary: ${error.message}`);
  const s = data as unknown as PurchasingSummary;
  return {
    shortages: s.shortages ?? 0,
    newRequests: s.newRequests ?? 0,
    urgentRequests: s.urgentRequests ?? 0,
    openOrders: s.openOrders ?? 0,
    lateOrders: s.lateOrders ?? 0,
    drafts: s.drafts ?? 0,
    unread: s.unread ?? 0,
  };
}

export interface PurchaseMaterial {
  id: string;
  code: string | null;
  name: string;
  baseUnit: string;
  minQty: number;
  qty: number;
  dailyIssue: number;
  daysLeft: number | null;
  belowMin: boolean;
  onTheWay: number;
  requested: number;
  requestedUrgent: boolean;
  lastSupplier: string | null;
  lastReceivedAt: string | null;
  packs: Pack[];
}

/** كل المواد الفعّالة مع الموجود والحد وبالطريق والمطلوب وآخر مورد (v_purchase_materials). */
export async function purchaseMaterials(): Promise<PurchaseMaterial[]> {
  await requireStaff();
  const supabase = await createClient();
  const [{ data, error }, { data: units, error: unitError }] = await Promise.all([
    supabase
      .from("v_purchase_materials")
      .select(
        "material_id, code, name, base_unit, sort_order, qty_base, min_qty, avg_daily_issue, days_left, below_min, on_the_way, requested, requested_urgent, last_supplier, last_received_at",
      )
      .order("sort_order")
      .order("name"),
    supabase
      .from("raw_material_units")
      .select("id, material_id, unit_name, factor_to_base")
      .eq("is_active", true)
      .order("factor_to_base"),
  ]);
  if (error) throw new Error(`Could not load purchase materials: ${error.message}`);
  if (unitError) throw new Error(`Could not load units: ${unitError.message}`);
  const packsOf = new Map<string, Pack[]>();
  for (const u of units) {
    const list = packsOf.get(u.material_id) ?? [];
    list.push({ id: u.id, name: u.unit_name, factor: Number(u.factor_to_base) });
    packsOf.set(u.material_id, list);
  }
  return data.map((m) => ({
    id: m.material_id!,
    code: m.code,
    name: m.name!,
    baseUnit: m.base_unit!,
    minQty: Number(m.min_qty ?? 0),
    qty: Number(m.qty_base ?? 0),
    dailyIssue: Number(m.avg_daily_issue ?? 0),
    daysLeft: m.days_left,
    belowMin: !!m.below_min,
    onTheWay: Number(m.on_the_way ?? 0),
    requested: Number(m.requested ?? 0),
    requestedUrgent: !!m.requested_urgent,
    lastSupplier: m.last_supplier,
    lastReceivedAt: m.last_received_at,
    packs: packsOf.get(m.material_id!) ?? [],
  }));
}

async function namesOf(supabase: Db, ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  if (unique.length === 0) return new Map();
  const { data } = await supabase.from("v_staff_names").select("id, full_name").in("id", unique);
  return new Map((data ?? []).map((n) => [n.id!, n.full_name!]));
}

// ─── طلبات الشراء من المستودع ────────────────────────────────────────
interface PurchaseRequestLine {
  id: string;
  materialId: string;
  materialName: string;
  baseUnit: string;
  qtyBase: number;
  enteredQty: number;
  unitId: string | null;
  unitName: string | null;
  urgent: boolean;
  stockAtRequest: number | null;
  note: string | null;
  // على أي أمر (مش مسودة ولا ملغي)
  orderNumbers: string[];
}

export interface PurchaseRequestDoc {
  id: string;
  requestedAt: string;
  requestedBy: string;
  note: string | null;
  status: RequestStatus;
  seenAt: string | null;
  seenBy: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionNote: string | null;
  urgent: boolean;
  lines: PurchaseRequestLine[];
}

const REQUEST_SELECT =
  "id, requested_at, requested_by, note, status, seen_at, seen_by, decided_at, decided_by, decision_note, purchase_request_lines(id, material_id, qty_base, entered_qty, entered_unit_id, urgent, stock_at_request, note, material:raw_materials(name, base_unit), unit:raw_material_units(unit_name), purchase_order_lines(order:purchase_orders(number, status)))";

type RequestRow = {
  id: string;
  requested_at: string;
  requested_by: string;
  note: string | null;
  status: string;
  seen_at: string | null;
  seen_by: string | null;
  decided_at: string | null;
  decided_by: string | null;
  decision_note: string | null;
  purchase_request_lines: {
    id: string;
    material_id: string;
    qty_base: number;
    entered_qty: number;
    entered_unit_id: string | null;
    urgent: boolean;
    stock_at_request: number | null;
    note: string | null;
    material: { name: string; base_unit: string };
    unit: { unit_name: string } | null;
    purchase_order_lines: { order: { number: string; status: string } }[];
  }[];
};

function toRequestDoc(r: RequestRow, names: Map<string, string>): PurchaseRequestDoc {
  const lines = r.purchase_request_lines
    .map((l) => ({
      id: l.id,
      materialId: l.material_id,
      materialName: l.material.name,
      baseUnit: l.material.base_unit,
      qtyBase: Number(l.qty_base),
      enteredQty: Number(l.entered_qty),
      unitId: l.entered_unit_id,
      unitName: l.unit?.unit_name ?? null,
      urgent: l.urgent,
      stockAtRequest: l.stock_at_request === null ? null : Number(l.stock_at_request),
      note: l.note,
      orderNumbers: l.purchase_order_lines
        .filter((p) => p.order.status !== "draft" && p.order.status !== "cancelled")
        .map((p) => p.order.number),
    }))
    .sort(
      (a, b) => Number(b.urgent) - Number(a.urgent) || a.materialName.localeCompare(b.materialName, "ar"),
    );
  return {
    id: r.id,
    requestedAt: r.requested_at,
    requestedBy: names.get(r.requested_by) ?? "",
    note: r.note,
    status: r.status as RequestStatus,
    seenAt: r.seen_at,
    seenBy: r.seen_by ? (names.get(r.seen_by) ?? "") : null,
    decidedAt: r.decided_at,
    decidedBy: r.decided_by ? (names.get(r.decided_by) ?? "") : null,
    decisionNote: r.decision_note,
    urgent: lines.some((l) => l.urgent),
    lines,
  };
}

/** طلبات الشراء، الأحدث أول. open = اللي لسا ما انرد عليها (انبعت أو انشاف أو جزء منها). */
export async function listPurchaseRequests(
  opts: { open?: boolean; limit?: number } = {},
): Promise<PurchaseRequestDoc[]> {
  await requireStaff();
  const supabase = await createClient();
  let q = supabase
    .from("purchase_requests")
    .select(REQUEST_SELECT)
    .order("requested_at", { ascending: false })
    .limit(opts.limit ?? 60);
  if (opts.open) q = q.in("status", ["sent", "seen", "partly_ordered"]);
  const { data, error } = await q;
  if (error) throw new Error(`Could not load purchase requests: ${error.message}`);
  const rows = data as unknown as RequestRow[];
  const names = await namesOf(
    supabase,
    rows.flatMap((r) => [r.requested_by, r.seen_by, r.decided_by]),
  );
  return rows.map((r) => toRequestDoc(r, names));
}

export async function getPurchaseRequest(id: string): Promise<PurchaseRequestDoc | null> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_requests")
    .select(REQUEST_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the purchase request: ${error.message}`);
  if (!data) return null;
  const r = data as unknown as RequestRow;
  const names = await namesOf(supabase, [r.requested_by, r.seen_by, r.decided_by]);
  return toRequestDoc(r, names);
}

// ─── أوامر الشراء ───────────────────────────────────────────────────
interface PurchaseOrderLine {
  id: string;
  sort: number;
  materialId: string;
  materialName: string;
  baseUnit: string;
  qtyBase: number;
  enteredQty: number;
  unitId: string | null;
  unitName: string | null;
  factor: number;
  received: number;
  requestLineId: string | null;
}

export interface PurchaseOrderDoc {
  id: string;
  number: string;
  supplierName: string;
  expectedOn: string | null;
  status: OrderStatus;
  note: string | null;
  createdAt: string;
  createdBy: string;
  sentAt: string | null;
  closedAt: string | null;
  closedReason: string | null;
  lines: PurchaseOrderLine[];
  // الاستلامات على الأمر (مين وإيمتى وشو)
  receipts: { id: number; at: string; by: string; materialName: string; qtyBase: number; baseUnit: string }[];
}

const ORDER_SELECT =
  "id, number, supplier_name, expected_on, status, note, created_at, created_by, sent_at, closed_at, closed_reason, supplier_option:lookup_options(name), purchase_order_lines(id, material_id, qty_base, entered_qty, entered_unit_id, request_line_id, material:raw_materials(name, base_unit, sort_order), unit:raw_material_units(unit_name, factor_to_base))";

type OrderRow = {
  id: string;
  number: string;
  supplier_name: string;
  expected_on: string | null;
  status: string;
  note: string | null;
  created_at: string;
  created_by: string;
  sent_at: string | null;
  closed_at: string | null;
  closed_reason: string | null;
  supplier_option: { name: string } | null;
  purchase_order_lines: {
    id: string;
    material_id: string;
    qty_base: number;
    entered_qty: number;
    entered_unit_id: string | null;
    request_line_id: string | null;
    material: { name: string; base_unit: string; sort_order: number };
    unit: { unit_name: string; factor_to_base: number } | null;
  }[];
};

async function loadOrders(
  supabase: Db,
  filter: { id?: string; statuses?: readonly OrderStatus[]; limit?: number; since?: string },
  withReceipts: boolean,
): Promise<PurchaseOrderDoc[]> {
  let q = supabase
    .from("purchase_orders")
    .select(ORDER_SELECT)
    .order("created_at", { ascending: false })
    .limit(filter.limit ?? 60);
  if (filter.id) q = q.eq("id", filter.id);
  if (filter.statuses) q = q.in("status", [...filter.statuses]);
  if (filter.since) q = q.gte("created_at", filter.since);
  const { data, error } = await q;
  if (error) throw new Error(`Could not load purchase orders: ${error.message}`);
  const rows = (data ?? []) as unknown as OrderRow[];
  const lineIds = rows.flatMap((o) => o.purchase_order_lines.map((l) => l.id));
  const { data: moves, error: moveError } = lineIds.length
    ? await supabase
        .from("raw_movements")
        .select("id, occurred_at, qty_base, created_by, purchase_order_line_id")
        .in("purchase_order_line_id", lineIds)
        .order("occurred_at")
    : { data: [], error: null };
  if (moveError) throw new Error(`Could not load receipts: ${moveError.message}`);
  const receivedOf = new Map<string, number>();
  for (const m of moves ?? []) {
    const key = m.purchase_order_line_id!;
    receivedOf.set(key, (receivedOf.get(key) ?? 0) + Number(m.qty_base));
  }
  const names = await namesOf(supabase, [
    ...rows.map((o) => o.created_by),
    ...(withReceipts ? (moves ?? []).map((m) => m.created_by) : []),
  ]);
  return rows.map((o) => {
    const lines = o.purchase_order_lines
      .map((l) => ({
        id: l.id,
        materialId: l.material_id,
        materialName: l.material.name,
        baseUnit: l.material.base_unit,
        sort: l.material.sort_order,
        qtyBase: Number(l.qty_base),
        enteredQty: Number(l.entered_qty),
        unitId: l.entered_unit_id,
        unitName: l.unit?.unit_name ?? null,
        factor: Number(l.unit?.factor_to_base ?? 1),
        received: Math.round((receivedOf.get(l.id) ?? 0) * 1000) / 1000,
        requestLineId: l.request_line_id,
      }))
      .sort((a, b) => a.sort - b.sort || a.materialName.localeCompare(b.materialName, "ar"));
    const lineOf = new Map(lines.map((l) => [l.id, l]));
    return {
      id: o.id,
      number: o.number,
      supplierName: o.supplier_option?.name ?? o.supplier_name,
      expectedOn: o.expected_on,
      status: o.status as OrderStatus,
      note: o.note,
      createdAt: o.created_at,
      createdBy: names.get(o.created_by) ?? "",
      sentAt: o.sent_at,
      closedAt: o.closed_at,
      closedReason: o.closed_reason,
      lines,
      receipts: withReceipts
        ? (moves ?? [])
            .filter((m) => lineOf.has(m.purchase_order_line_id!))
            .map((m) => {
              const l = lineOf.get(m.purchase_order_line_id!)!;
              return {
                id: m.id,
                at: m.occurred_at,
                by: (m.created_by && names.get(m.created_by)) || "",
                materialName: l.materialName,
                qtyBase: Number(m.qty_base),
                baseUnit: l.baseUnit,
              };
            })
        : [],
    };
  });
}

/** أوامر الشراء، الأحدث أول. statuses = فلتر الحالة. */
export async function listPurchaseOrders(
  opts: { statuses?: readonly OrderStatus[]; limit?: number; withReceipts?: boolean; since?: string } = {},
): Promise<PurchaseOrderDoc[]> {
  await requireStaff();
  const supabase = await createClient();
  return loadOrders(supabase, opts, opts.withReceipts ?? false);
}

export async function getPurchaseOrder(id: string): Promise<PurchaseOrderDoc | null> {
  await requireStaff();
  const supabase = await createClient();
  const [order] = await loadOrders(supabase, { id }, true);
  return order ?? null;
}

export interface PurchasingAttention {
  lateOrders: { id: string; number: string; supplierName: string; expectedOn: string }[];
  urgentUnseen: { id: string; requestedAt: string; materials: string[] }[];
}

/**
 * لـ"لازم تتصرف" بلوحة الإدارة: أمر شراء فات يوم وصوله بأكثر من يومين، وطلب عاجل من المستودع
 * ما انشاف من ساعتين. استعلامين صغار (فهارس جزئية على المفتوح).
 */
export async function purchasingAttention(today: string, now: Date): Promise<PurchasingAttention> {
  await requireStaff();
  const supabase = await createClient();
  const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - 2 * 86_400_000).toISOString().slice(0, 10);
  const [orders, requests] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select("id, number, supplier_name, expected_on")
      .in("status", ["sent", "partly_received"])
      .lt("expected_on", cutoff)
      .order("expected_on"),
    supabase
      .from("purchase_requests")
      .select("id, requested_at, purchase_request_lines!inner(urgent, material:raw_materials(name))")
      .eq("status", "sent")
      .eq("purchase_request_lines.urgent", true)
      .lt("requested_at", new Date(now.getTime() - 2 * 3_600_000).toISOString())
      .order("requested_at"),
  ]);
  if (orders.error) throw new Error(`Could not load late purchase orders: ${orders.error.message}`);
  if (requests.error) throw new Error(`Could not load urgent requests: ${requests.error.message}`);
  return {
    lateOrders: orders.data.map((o) => ({
      id: o.id,
      number: o.number,
      supplierName: o.supplier_name,
      expectedOn: o.expected_on!,
    })),
    urgentUnseen: requests.data.map((r) => ({
      id: r.id,
      requestedAt: r.requested_at,
      materials: r.purchase_request_lines.map((l) => l.material.name),
    })),
  };
}
