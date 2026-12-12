import "server-only";
import { requireStaff } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isWaitingTooLong, type OrderStatus, type Pack } from "./logic";

type Db = Awaited<ReturnType<typeof createClient>>;

export interface PurchasingSummary {
  shortages: number;
  openOrders: number;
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
    openOrders: s.openOrders ?? 0,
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
  lastReceivedAt: string | null;
  packs: Pack[];
}

/** كل المواد الفعّالة مع الموجود والحد وبالطريق (v_purchase_materials). */
export async function purchaseMaterials(): Promise<PurchaseMaterial[]> {
  await requireStaff();
  const supabase = await createClient();
  const [{ data, error }, { data: units, error: unitError }] = await Promise.all([
    supabase
      .from("v_purchase_materials")
      .select(
        "material_id, code, name, base_unit, sort_order, qty_base, min_qty, avg_daily_issue, days_left, below_min, on_the_way, last_received_at",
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

// ─── المشتريات ───────────────────────────────────────────────────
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
  unitPrice: number | null;
  received: number;
}

export interface PurchaseOrderDoc {
  id: string;
  number: string;
  boughtOn: string | null;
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
  "id, number, bought_on, status, note, created_at, created_by, sent_at, closed_at, closed_reason, purchase_order_lines(id, material_id, qty_base, entered_qty, entered_unit_id, unit_price, material:raw_materials(name, base_unit, sort_order), unit:raw_material_units(unit_name, factor_to_base))";

type OrderRow = {
  id: string;
  number: string;
  bought_on: string | null;
  status: string;
  note: string | null;
  created_at: string;
  created_by: string;
  sent_at: string | null;
  closed_at: string | null;
  closed_reason: string | null;
  purchase_order_lines: {
    id: string;
    material_id: string;
    qty_base: number;
    entered_qty: number;
    entered_unit_id: string | null;
    unit_price: number | null;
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
        unitPrice: l.unit_price === null ? null : Number(l.unit_price),
        received: Math.round((receivedOf.get(l.id) ?? 0) * 1000) / 1000,
      }))
      .sort((a, b) => a.sort - b.sort || a.materialName.localeCompare(b.materialName, "ar"));
    const lineOf = new Map(lines.map((l) => [l.id, l]));
    return {
      id: o.id,
      number: o.number,
      boughtOn: o.bought_on,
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

/** المشتريات، الأحدث أول. statuses = فلتر الحالة. */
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
  waiting: { id: string; number: string; boughtOn: string; by: string }[];
}

/**
 * لـ"لازم تتصرف" بلوحة الإدارة: شي انشرى من يومين أو أكثر وما وصل كله للمستودع.
 * استعلام صغير (فهرس جزئي على المفتوح).
 */
export async function purchasingAttention(today: string): Promise<PurchasingAttention> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_orders")
    .select("id, number, status, bought_on, created_by")
    .in("status", ["sent", "partly_received"])
    .not("bought_on", "is", null)
    .order("bought_on");
  if (error) throw new Error(`Could not load waiting purchases: ${error.message}`);
  const waiting = data.filter((o) =>
    isWaitingTooLong({ status: o.status as OrderStatus, boughtOn: o.bought_on }, today),
  );
  const names = await namesOf(
    supabase,
    waiting.map((o) => o.created_by),
  );
  return {
    waiting: waiting.map((o) => ({
      id: o.id,
      number: o.number,
      boughtOn: o.bought_on!,
      by: names.get(o.created_by) ?? "",
    })),
  };
}
