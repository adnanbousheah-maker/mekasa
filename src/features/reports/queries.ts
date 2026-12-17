import "server-only";
import { requireManager } from "@/features/auth/session";
import { signedPhotoUrl } from "@/features/photos/queries";
import { voidedIds } from "@/features/voids/queries";
import { fetchAll } from "@/lib/supabase/paging";
import { createClient } from "@/lib/supabase/server";
import { businessDate } from "@/lib/time";
import { addDays, rangeStart, type Range } from "./format";

// قراءات لوحة الأدمن. كلها بجلسة الأدمن (RLS بتعطيه كل المواقع).

export interface ReportLocation {
  id: string;
  name: string;
  kind: "factory" | "branch";
}

export interface ReportProduct {
  id: string;
  nameEn: string;
  piecesPerCake: number | null;
  isActive: boolean;
}

async function db() {
  await requireManager();
  return createClient();
}

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`Could not load ${what}: ${error?.message ?? "unknown"}`);
}

export async function listReportLocations(): Promise<ReportLocation[]> {
  const supabase = await db();
  const { data, error } = await supabase
    .from("locations")
    .select("id, name, kind")
    .in("kind", ["factory", "branch"])
    .eq("is_active", true)
    .order("sort_order");
  if (error) fail("locations", error);
  return data as ReportLocation[];
}

export async function listReportProducts(): Promise<ReportProduct[]> {
  const supabase = await db();
  const { data, error } = await supabase
    .from("v_products")
    .select("id, name_en, effective_pieces_per_cake, is_active")
    .eq("kind", "cake")
    .order("sort_order");
  if (error) fail("products", error);
  return data.map((p) => ({
    id: p.id!,
    nameEn: p.name_en!,
    piecesPerCake: p.effective_pieces_per_cake,
    isActive: p.is_active!,
  }));
}

// ─── الستوك والاستهلاك ───────────────────────────────────────────────

/** الكمية الحالية بالقطع: [صنف][موقع]. */
export async function stockByProduct(locationId?: string): Promise<Map<string, Map<string, number>>> {
  const supabase = await db();
  let query = supabase.from("v_stock_by_product").select("location_id, product_id, qty_pieces");
  // صفحة موقع واحد بتقرأ موقعها بس (المرحلة 5.6)
  if (locationId) query = query.eq("location_id", locationId);
  const { data, error } = await query;
  if (error) fail("stock", error);
  const map = new Map<string, Map<string, number>>();
  for (const row of data) {
    const byLocation = map.get(row.product_id!) ?? new Map<string, number>();
    byLocation.set(row.location_id!, row.qty_pieces!);
    map.set(row.product_id!, byLocation);
  }
  return map;
}

/** الحد المطلوب بالقطع: [صنف][فرع]. */
export async function parLevels(): Promise<Map<string, Map<string, number>>> {
  const supabase = await db();
  const { data, error } = await supabase.from("par_levels").select("location_id, product_id, par_pieces");
  if (error) fail("par levels", error);
  const map = new Map<string, Map<string, number>>();
  for (const row of data) {
    const byLocation = map.get(row.product_id) ?? new Map<string, number>();
    byLocation.set(row.location_id, row.par_pieces);
    map.set(row.product_id, byLocation);
  }
  return map;
}

/** الحد الأدنى بالقطع (بس اللي محدد إله): [صنف][فرع]. */
export async function minLevels(locationId?: string): Promise<Map<string, Map<string, number>>> {
  const supabase = await db();
  let query = supabase
    .from("par_levels")
    .select("location_id, product_id, min_pieces")
    .not("min_pieces", "is", null);
  if (locationId) query = query.eq("location_id", locationId);
  const { data, error } = await query;
  if (error) fail("min levels", error);
  const map = new Map<string, Map<string, number>>();
  for (const row of data) {
    const byLocation = map.get(row.product_id) ?? new Map<string, number>();
    byLocation.set(row.location_id, row.min_pieces!);
    map.set(row.product_id, byLocation);
  }
  return map;
}

/** الحد الأدنى حسب اليوم للفروع بالقطع: [صنف][فرع][يوم 1 الأحد … 7 السبت]. بس اللي محدد إله. */
export async function dailyMinLevels(locationId: string): Promise<Map<string, Map<number, number>>> {
  const supabase = await db();
  const { data, error } = await supabase
    .from("par_level_daily_min")
    .select("product_id, weekday, min_pieces")
    .eq("location_id", locationId)
    .not("min_pieces", "is", null);
  if (error) fail("daily min levels", error);
  const map = new Map<string, Map<number, number>>();
  for (const row of data) {
    const byDay = map.get(row.product_id) ?? new Map<number, number>();
    byDay.set(row.weekday, row.min_pieces!);
    map.set(row.product_id, byDay);
  }
  return map;
}

/** كل اللي تحت الحد الأدنى بكل المواقع (فروع، مصنع، مستودع تغليف)، مجمّع حسب الموقع. */
export async function belowMinByLocation(): Promise<
  {
    locationId: string;
    locationName: string;
    kind: string;
    items: { name: string; qty: number; ppc: number | null }[];
  }[]
> {
  const supabase = await db();
  const { data, error } = await supabase
    .from("v_below_min")
    .select(
      "location_id, qty_pieces, location:locations!inner(name, kind), product:products!inner(name_en, sell_mode, pieces_per_cake)",
    );
  if (error) fail("below min", error);
  const { data: settings } = await supabase.from("app_settings").select("default_pieces_per_cake").single();
  const out = new Map<
    string,
    {
      locationId: string;
      locationName: string;
      kind: string;
      items: { name: string; qty: number; ppc: number | null }[];
    }
  >();
  for (const row of data) {
    const entry = out.get(row.location_id!) ?? {
      locationId: row.location_id!,
      locationName: row.location.name,
      kind: row.location.kind,
      items: [],
    };
    entry.items.push({
      name: row.product.name_en,
      qty: row.qty_pieces ?? 0,
      ppc:
        row.product.sell_mode === "pieces_only"
          ? null
          : (row.product.pieces_per_cake ?? settings?.default_pieces_per_cake ?? 10),
    });
    out.set(row.location_id!, entry);
  }
  return [...out.values()];
}

/** الاستهلاك بالقطع بين يومين (مع الطرفين، والنهاية افتراضياً اليوم): [صنف][فرع]. */
export async function consumptionSince(
  fromIso: string,
  untilIso?: string,
  locationId?: string,
): Promise<Map<string, Map<string, number>>> {
  const supabase = await db();
  const data = await fetchAll((from, to) => {
    let query = supabase
      .from("v_count_consumption")
      .select("location_id, product_id, consumed_pieces")
      .gte("business_date", fromIso);
    if (untilIso) query = query.lte("business_date", untilIso);
    if (locationId) query = query.eq("location_id", locationId);
    return query.order("count_id").order("product_id").range(from, to);
  }, "consumption");
  const map = new Map<string, Map<string, number>>();
  for (const row of data) {
    const byLocation = map.get(row.product_id!) ?? new Map<string, number>();
    byLocation.set(row.location_id!, (byLocation.get(row.location_id!) ?? 0) + row.consumed_pieces!);
    map.set(row.product_id!, byLocation);
  }
  return map;
}

// ─── الجرودات ────────────────────────────────────────────────────────

export interface CountListRow {
  id: string;
  locationId: string;
  locationName: string;
  businessDate: string;
  startedAt: string;
  confirmedAt: string;
  method: "manual" | "photo";
  isOpening: boolean;
  countedBy: string;
  scheduleTime: string | null;
  lineCount: number;
  consumedCakes: number;
  consumedLooseOnly: number;
  impossibleLines: number;
  staffCorrectedLines: number;
  photoPath: string | null;
  // انلغى (void_count): أرقامه ما بتدخل، والفرق راح على الجرد اللي بعده
  isVoided: boolean;
  // الأدمن اعتمد الفرق (بس من lastCountByLocation)
  approved?: boolean;
}

const COUNT_LIST_COLUMNS =
  "id, location_id, business_date, started_at, confirmed_at, method, is_opening, counted_by, schedule_time, line_count, consumed_cakes, consumed_loose_only, impossible_lines, staff_corrected_lines, photo_path, is_voided";

async function staffNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const supabase = await db();
  const { data, error } = await supabase
    .from("staff")
    .select("id, full_name")
    .in("id", [...new Set(ids)]);
  if (error) fail("staff names", error);
  return new Map(data.map((s) => [s.id, s.full_name]));
}

export interface CountsQuery {
  locationId?: string;
  limit?: number;
  from?: string;
  to?: string;
  method?: "manual" | "photo";
  id?: string;
  /** مين جرد (رقم الموظف) */
  who?: string;
  /** فيها أرقام مستحيلة أو تصحيحات من الموظف */
  issues?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- نفس الفلاتر على استعلام بعدد أو بدونه
function filterCounts<Q extends { eq: any; gte: any; lte: any; or: any }>(query: Q, filter: CountsQuery): Q {
  let q = query;
  if (filter.locationId) q = q.eq("location_id", filter.locationId);
  if (filter.id) q = q.eq("id", filter.id);
  if (filter.from) q = q.gte("business_date", filter.from);
  if (filter.to) q = q.lte("business_date", filter.to);
  if (filter.method) q = q.eq("method", filter.method);
  if (filter.who) q = q.eq("counted_by", filter.who);
  if (filter.issues) q = q.or("impossible_lines.gt.0,staff_corrected_lines.gt.0");
  return q;
}

type CountListDbRow = {
  id: string | null;
  location_id: string | null;
  business_date: string | null;
  started_at: string | null;
  confirmed_at: string | null;
  method: "manual" | "photo" | null;
  is_opening: boolean | null;
  counted_by: string | null;
  schedule_time: string | null;
  line_count: number | null;
  consumed_cakes: number | null;
  consumed_loose_only: number | null;
  impossible_lines: number | null;
  staff_corrected_lines: number | null;
  photo_path: string | null;
  is_voided: boolean | null;
};

async function toCountRows(data: CountListDbRow[]): Promise<CountListRow[]> {
  const supabase = await db();
  // كل المواقع (مش بس الفروع والمصنع)، مشان جرد مستودع التغليف يبين باسمه
  const [{ data: locations }, names] = await Promise.all([
    supabase.from("locations").select("id, name"),
    staffNames(data.map((c) => c.counted_by!)),
  ]);
  const locationNames = new Map((locations ?? []).map((l) => [l.id, l.name]));
  return data.map((c) => ({
    id: c.id!,
    locationId: c.location_id!,
    locationName: locationNames.get(c.location_id!) ?? "",
    businessDate: c.business_date!,
    startedAt: c.started_at!,
    confirmedAt: c.confirmed_at!,
    method: c.method!,
    isOpening: c.is_opening!,
    countedBy: names.get(c.counted_by!) ?? "",
    scheduleTime: c.schedule_time,
    lineCount: c.line_count!,
    consumedCakes: Number(c.consumed_cakes ?? 0),
    consumedLooseOnly: c.consumed_loose_only!,
    impossibleLines: c.impossible_lines!,
    staffCorrectedLines: c.staff_corrected_lines!,
    photoPath: c.photo_path,
    isVoided: c.is_voided ?? false,
  }));
}

/** آخر الجرودات (الأحدث أول)، بحد. */
export async function listCounts(filter: CountsQuery = {}): Promise<CountListRow[]> {
  const supabase = await db();
  const { data, error } = await filterCounts(
    supabase
      .from("v_count_list")
      .select(COUNT_LIST_COLUMNS)
      .order("started_at", { ascending: false })
      .limit(filter.limit ?? 100),
    filter,
  );
  if (error) fail("counts", error);
  return toCountRows(data as CountListDbRow[]);
}

/** صفحة من الجرودات بالفلاتر كلها بقاعدة البيانات، مع العدد الكلي. `page` من 1. */
export async function pageCounts(
  filter: CountsQuery,
  page: number,
  size: number,
): Promise<{ rows: CountListRow[]; total: number }> {
  const supabase = await db();
  const start = (Math.max(1, page) - 1) * size;
  const { data, error, count } = await filterCounts(
    supabase
      .from("v_count_list")
      .select(COUNT_LIST_COLUMNS, { count: "exact" })
      .order("started_at", { ascending: false })
      .order("id")
      .range(start, start + size - 1),
    filter,
  );
  if (error) fail("counts", error);
  return { rows: await toCountRows(data as CountListDbRow[]), total: count ?? 0 };
}

/** كل الجرودات اللي بتطابق الفلاتر (للتصدير، نفس فلاتر الصفحة بدون حد). */
export async function allCounts(filter: CountsQuery): Promise<CountListRow[]> {
  const supabase = await db();
  const data = await fetchAll(
    (a, b) =>
      filterCounts(
        supabase
          .from("v_count_list")
          .select(COUNT_LIST_COLUMNS)
          .order("started_at", { ascending: false })
          .order("id")
          .range(a, b),
        filter,
      ),
    "counts",
  );
  return toCountRows(data as CountListDbRow[]);
}

/** الموظفين اللي إلهم جرودات (لفلتر "مين جرد"). */
export async function countersForFilter(): Promise<{ id: string; name: string }[]> {
  const supabase = await db();
  const { data, error } = await supabase
    .from("staff")
    .select("id, full_name")
    .not("location_id", "is", null)
    .order("full_name");
  if (error) fail("staff", error);
  return data.map((s) => ({ id: s.id, name: s.full_name }));
}

export interface BreakdownLine {
  lineId: string;
  productId: string;
  productName: string;
  dayNumber: number | null;
  piecesPerCake: number | null;
  wholeCakes: number;
  loosePieces: number;
  counted: number;
  prev: number | null;
  in: number;
  out: number;
  waste: number;
  other: number;
  adjustment: number;
  expected: number;
  ocr: {
    wholeCakes: number | null;
    loosePieces: number | null;
    wholeConfidence: number | null;
    piecesConfidence: number | null;
  };
}

interface AuditEntry {
  id: number;
  changedAt: string;
  changedBy: string;
  reason: string | null;
  productName: string;
  before: { wholeCakes: number; loosePieces: number };
  after: { wholeCakes: number; loosePieces: number };
}

export interface CountDetail {
  summary: CountListRow;
  locationKind: "factory" | "branch";
  lines: BreakdownLine[];
  audit: AuditEntry[];
  photoUrl: string | null;
}

export async function getCountDetail(countId: string): Promise<CountDetail | null> {
  const supabase = await db();
  const { data: row, error } = await supabase
    .from("v_count_list")
    .select(COUNT_LIST_COLUMNS)
    .eq("id", countId)
    .maybeSingle();
  if (error) fail("count", error);
  if (!row) return null;

  const [{ data: breakdown, error: bError }, products, locations, [summary]] = await Promise.all([
    supabase.rpc("count_breakdown", { p_count_id: countId }),
    listReportProducts(),
    listReportLocations(),
    listCounts({ id: countId, limit: 1 }),
  ]);
  if (bError) fail("count breakdown", bError);
  // دفعات هالجرد بس (كانت كل الدفعات من أول يوم)
  const batchIds = [...new Set(breakdown.map((b) => b.batch_id).filter((id): id is string => !!id))];
  const { data: batches } = batchIds.length
    ? await supabase.from("batches").select("id, day_number").in("id", batchIds)
    : { data: [] };
  const productNames = new Map(products.map((p) => [p.id, p.nameEn]));
  const dayOf = new Map((batches ?? []).map((b) => [b.id, b.day_number]));

  const lineIds = breakdown.map((b) => b.line_id);
  const { data: audit, error: aError } = await supabase
    .from("audit_log")
    .select("id, changed_at, changed_by, reason, row_id, old_values, new_values")
    .eq("table_name", "stock_count_lines")
    .in("row_id", lineIds.length ? lineIds : ["-"])
    .order("id", { ascending: false });
  if (aError) fail("audit log", aError);

  const names = await staffNames([
    row.counted_by!,
    ...audit.map((a) => a.changed_by).filter((id): id is string => !!id),
  ]);
  const productOfLine = new Map(breakdown.map((b) => [b.line_id, b.product_id]));
  const location = locations.find((l) => l.id === row.location_id);

  const values = (v: unknown) => {
    const o = (v ?? {}) as { whole_cakes?: number; loose_pieces?: number };
    return { wholeCakes: o.whole_cakes ?? 0, loosePieces: o.loose_pieces ?? 0 };
  };

  return {
    summary: { ...summary, countedBy: names.get(row.counted_by!) ?? summary.countedBy },
    locationKind: location?.kind ?? "branch",
    lines: breakdown.map((b) => ({
      lineId: b.line_id,
      productId: b.product_id,
      productName: productNames.get(b.product_id) ?? "",
      dayNumber: b.batch_id ? (dayOf.get(b.batch_id) ?? null) : null,
      piecesPerCake: b.pieces_per_cake,
      wholeCakes: b.whole_cakes,
      loosePieces: b.loose_pieces,
      counted: b.counted_qty,
      prev: b.prev_qty,
      in: b.in_qty,
      out: b.out_qty,
      waste: b.waste_qty,
      other: b.other_qty,
      adjustment: b.adjustment_qty,
      expected: b.expected_qty,
      ocr: {
        wholeCakes: b.ocr_whole_cakes,
        loosePieces: b.ocr_loose_pieces,
        wholeConfidence: b.ocr_whole_confidence === null ? null : Number(b.ocr_whole_confidence),
        piecesConfidence: b.ocr_pieces_confidence === null ? null : Number(b.ocr_pieces_confidence),
      },
    })),
    audit: audit.map((a) => ({
      id: a.id,
      changedAt: a.changed_at,
      changedBy: (a.changed_by && names.get(a.changed_by)) || "",
      reason: a.reason,
      productName: productNames.get(productOfLine.get(a.row_id) ?? "") ?? "",
      before: values(a.old_values),
      after: values(a.new_values),
    })),
    photoUrl: row.photo_path ? await signedPhotoUrl("count-photos", row.photo_path) : null,
  };
}

// ─── التالف ──────────────────────────────────────────────────────────

export interface WasteRow {
  id: string;
  occurredAt: string;
  locationId: string;
  locationName: string;
  productName: string;
  piecesPerCake: number | null;
  enteredUnit: "cake" | "piece";
  enteredQty: number;
  qtyPieces: number;
  reason: "expired" | "broken" | "other";
  // اسم السبب من القائمة (بيتبع إعادة التسمية)
  reasonName: string;
  reasonColor: string | null;
  note: string | null;
  photoPath: string | null;
  recordedBy: string;
  dayNumber: number | null;
}

export async function listWaste(
  range: Range,
  locationId?: string,
): Promise<{ from: string; rows: WasteRow[]; dispatchedPieces: number }> {
  const supabase = await db();
  const today = businessDate(new Date());
  const from = rangeStart(range, today);
  const fromInstant = new Date(`${from}T00:00:00+03:00`).toISOString();

  const [data, locations, products, dispatched] = await Promise.all([
    fetchAll(
      (from, to) =>
        (locationId
          ? supabase
              .from("waste_records")
              .select(
                "id, occurred_at, location_id, product_id, entered_unit, entered_qty, qty_pieces, pieces_per_cake_snapshot, reason, reason_note, photo_path, recorded_by, batch:batches(day_number), reason_option:lookup_options(name, color)",
              )
              .eq("location_id", locationId)
          : supabase
              .from("waste_records")
              .select(
                "id, occurred_at, location_id, product_id, entered_unit, entered_qty, qty_pieces, pieces_per_cake_snapshot, reason, reason_note, photo_path, recorded_by, batch:batches(day_number), reason_option:lookup_options(name, color)",
              )
        )
          .gte("occurred_at", fromInstant)
          .order("occurred_at", { ascending: false })
          .order("id")
          .range(from, to),
      "waste",
    ),
    listReportLocations(),
    listReportProducts(),
    // اللي طلع من المصنع للفروع بنفس الفترة (أساس نسبة التالف). كان بيوقف عند أول 1000 حركة.
    fetchAll(
      (from, to) =>
        supabase
          .from("stock_movements")
          .select("qty_pieces")
          .eq("movement_type", "receipt_in")
          .gte("occurred_at", fromInstant)
          .order("id")
          .range(from, to),
      "receipts",
    ),
  ]);
  const [names, { data: reasonOptions }, { data: voids, error: voidsError }] = await Promise.all([
    staffNames(data.map((w) => w.recorded_by)),
    supabase.from("lookup_options").select("code, name, color").eq("list_key", "waste_reasons"),
    // التالف الملغي ما بيدخل بالقائمة ولا بالمجاميع
    supabase.from("waste_voids").select("waste_record_id").gte("voided_at", fromInstant),
  ]);
  if (voidsError) fail("waste voids", voidsError);
  const voided = new Set(voids.map((v) => v.waste_record_id));
  const byCode = new Map((reasonOptions ?? []).filter((o) => o.code).map((o) => [o.code!, o]));
  const locationNames = new Map(locations.map((l) => [l.id, l.name]));
  const productNames = new Map(products.map((p) => [p.id, p.nameEn]));
  return {
    from,
    dispatchedPieces: dispatched.reduce((s, m) => s + m.qty_pieces, 0),
    rows: data
      .filter((w) => !voided.has(w.id))
      .map((w) => ({
        id: w.id,
        occurredAt: w.occurred_at,
        locationId: w.location_id,
        locationName: locationNames.get(w.location_id) ?? "",
        productName: productNames.get(w.product_id) ?? "",
        piecesPerCake: w.pieces_per_cake_snapshot,
        enteredUnit: w.entered_unit,
        enteredQty: w.entered_qty,
        qtyPieces: w.qty_pieces ?? 0,
        reason: w.reason,
        // السجلات القديمة بدون خيار: الاسم من رمزها
        reasonName: w.reason_option?.name ?? byCode.get(w.reason)?.name ?? w.reason,
        reasonColor: w.reason_option?.color ?? byCode.get(w.reason)?.color ?? null,
        // الملاحظة التلقائية لسبب من القائمة ما إلها معنى (الاسم بيبين لحاله)
        note: w.reason_note?.startsWith("[سبب] ") ? null : w.reason_note,
        photoPath: w.photo_path,
        recordedBy: names.get(w.recorded_by) ?? "",
        dayNumber: w.batch?.day_number ?? null,
      })),
  };
}

// ─── النظرة العامة ───────────────────────────────────────────────────

export interface SlotToday {
  scheduleId: string;
  locationId: string;
  timeOfDay: string;
  slotAt: string;
  status: "done" | "late" | "due" | "upcoming";
}

export async function slotsToday(): Promise<SlotToday[]> {
  const supabase = await db();
  const { data, error } = await supabase
    .from("v_count_slots_today")
    .select("schedule_id, location_id, time_of_day, slot_at, status")
    .order("slot_at");
  if (error) fail("count slots", error);
  return data.map((s) => ({
    scheduleId: s.schedule_id!,
    locationId: s.location_id!,
    timeOfDay: s.time_of_day!,
    slotAt: s.slot_at!,
    status: s.status as SlotToday["status"],
  }));
}

export interface FactoryBatchAlert {
  productId: string;
  productName: string;
  dayNumber: number;
  qty: number;
  piecesPerCake: number | null;
  isExpired: boolean;
}

export async function factoryBatchAlerts(): Promise<FactoryBatchAlert[]> {
  const supabase = await db();
  const [{ data, error }, products] = await Promise.all([
    supabase
      .from("v_factory_batches")
      .select("product_id, day_number, qty_pieces, is_last_day, is_expired")
      .or("is_last_day.eq.true,is_expired.eq.true")
      .gt("qty_pieces", 0),
    listReportProducts(),
  ]);
  if (error) fail("batches", error);
  const byId = new Map(products.map((p) => [p.id, p]));
  return data.map((b) => ({
    productId: b.product_id!,
    productName: byId.get(b.product_id!)?.nameEn ?? "",
    dayNumber: b.day_number!,
    qty: b.qty_pieces!,
    piecesPerCake: byId.get(b.product_id!)?.piecesPerCake ?? null,
    isExpired: b.is_expired!,
  }));
}

/** آخر جرد مؤكد بكل موقع. */
export async function lastCountByLocation(): Promise<Map<string, CountListRow>> {
  const counts = await listCounts({ limit: 200 });
  const map = new Map<string, CountListRow>();
  for (const c of counts) if (!c.isVoided && !map.has(c.locationId)) map.set(c.locationId, c);
  if (map.size > 0) {
    const supabase = await db();
    const { data, error } = await supabase
      .from("count_approvals")
      .select("count_id")
      .in(
        "count_id",
        [...map.values()].map((c) => c.id),
      );
    if (error) fail("count approvals", error);
    const approved = new Set(data.map((a) => a.count_id));
    for (const c of map.values()) c.approved = approved.has(c.id);
  }
  return map;
}

// ─── المصنع والدفعات ─────────────────────────────────────────────────

export interface FactoryMatrix {
  factoryId: string | null;
  dates: string[];
  shelfLifeDays: number;
  rows: {
    productId: string;
    nameEn: string;
    piecesPerCake: number | null;
    byDate: Map<string, number>;
    // المفرّز (صلاحية 30 يوم) عمود لحاله، مش بأعمدة أرقام الأيام
    frozen: number;
  }[];
  hasFrozen: boolean;
}

/** ستوك المصنع: صنف × تاريخ إنتاج (رقم اليوم)، الأقدم أول. */
export async function factoryMatrix(): Promise<FactoryMatrix> {
  const supabase = await db();
  const [locations, products, { data: batches, error }, { data: settings }] = await Promise.all([
    listReportLocations(),
    listReportProducts(),
    supabase
      .from("v_factory_batches")
      .select("product_id, production_date, qty_pieces, location_id, is_frozen")
      .gt("qty_pieces", 0),
    supabase.from("app_settings").select("factory_shelf_life_days").single(),
  ]);
  if (error) fail("factory batches", error);
  const factory = locations.find((l) => l.kind === "factory") ?? null;
  const today = businessDate(new Date());
  const shelf = settings?.factory_shelf_life_days ?? 7;
  const rows = products
    .map((p) => {
      const byDate = new Map<string, number>();
      let frozen = 0;
      for (const b of batches.filter((b) => b.product_id === p.id && b.location_id === factory?.id)) {
        if (b.is_frozen) frozen += b.qty_pieces!;
        else byDate.set(b.production_date!, (byDate.get(b.production_date!) ?? 0) + b.qty_pieces!);
      }
      return { productId: p.id, nameEn: p.nameEn, piecesPerCake: p.piecesPerCake, byDate, frozen };
    })
    .filter((r) => r.byDate.size > 0 || r.frozen > 0);
  const older = [...new Set(batches.filter((b) => !b.is_frozen).map((b) => b.production_date!))].filter(
    (d) => d < addDays(today, -(shelf - 1)),
  );
  const dates = [...older.sort(), ...Array.from({ length: shelf }, (_, i) => addDays(today, i - shelf + 1))];
  return {
    factoryId: factory?.id ?? null,
    dates,
    shelfLifeDays: shelf,
    rows,
    hasFrozen: rows.some((r) => r.frozen > 0),
  };
}

export interface ProductionCheck {
  productId: string;
  nameEn: string;
  // دفعة اليوم المفرّزة (سطر لحاله)
  frozen: boolean;
  piecesPerCake: number | null;
  produced: number;
  out: number;
  waste: number;
  expected: number;
  counted: number | null;
}

/** إنتاج اليوم ناقص اللي طلع منه (والتالف) لازم يساوي جرد دفعة اليوم. */
export async function productionVsCount(factoryId: string): Promise<ProductionCheck[]> {
  const supabase = await db();
  const today = businessDate(new Date());
  const [{ data: batches }, products] = await Promise.all([
    supabase.from("batches").select("id, product_id, is_frozen").eq("production_date", today),
    listReportProducts(),
  ]);
  if (!batches?.length) return [];
  const ids = batches.map((b) => b.id);
  const [{ data: rawMoves, error }, { data: lines }, voided] = await Promise.all([
    supabase
      .from("stock_movements")
      .select(
        "batch_id, qty_pieces, movement_type, occurred_at, production_line:production_lines(entry_id), dispatch_line:dispatch_lines(dispatch:dispatches(status))",
      )
      .eq("location_id", factoryId)
      .in("batch_id", ids),
    supabase
      .from("stock_count_lines")
      .select("batch_id, qty_pieces, count:stock_counts!inner(location_id, status, started_at)")
      .in("batch_id", ids)
      .eq("count.location_id", factoryId)
      .eq("count.status", "confirmed"),
    voidedIds("production"),
  ]);
  if (error) fail("production check", error);
  // الإنتاج الملغي والإخراج الملغي ما بيدخلوا (وعكسهم admin_correction أصلاً مش محسوب)
  const moves = (rawMoves ?? []).filter(
    (x) =>
      !(x.production_line && voided.has(x.production_line.entry_id)) &&
      x.dispatch_line?.dispatch?.status !== "cancelled",
  );
  const byId = new Map(products.map((p) => [p.id, p]));
  return batches
    .map((b) => {
      const m = moves.filter((x) => x.batch_id === b.id);
      const sum = (types: string[]) =>
        m.filter((x) => types.includes(x.movement_type)).reduce((s, x) => s + x.qty_pieces, 0);
      const latest = (lines ?? [])
        .filter((l) => l.batch_id === b.id)
        .sort((a, c) => c.count.started_at.localeCompare(a.count.started_at))[0];
      const produced = sum(["production"]);
      const out = -sum(["dispatch_out"]);
      const waste = -sum(["waste"]);
      const p = byId.get(b.product_id);
      return {
        productId: b.product_id,
        nameEn: p?.nameEn ?? "",
        frozen: b.is_frozen,
        piecesPerCake: p?.piecesPerCake ?? null,
        produced,
        out,
        waste,
        expected: produced - out - waste,
        counted: latest ? (latest.qty_pieces ?? 0) : null,
      };
    })
    .filter((r) => r.produced > 0);
}

/** مسار صورة تالف (للرابط المؤقت وقت الكبس). */
export async function wastePhotoPath(wasteId: string): Promise<string | null> {
  const supabase = await db();
  const { data } = await supabase.from("waste_records").select("photo_path").eq("id", wasteId).maybeSingle();
  return data?.photo_path ?? null;
}

export interface ProductionRecord {
  id: string;
  recordedAt: string;
  recordedBy: string;
  productionDate: string;
  lines: { productId: string; qtyPieces: number; frozen: boolean }[];
  voided: boolean;
}

/** تسجيلات الإنتاج بآخر أيام (للإلغاء من لوحة الإدارة إذا انسجل غلط أو مرتين). */
export async function recentProduction(factoryId: string, days = 7): Promise<ProductionRecord[]> {
  const supabase = await db();
  const since = addDays(businessDate(new Date()), -(days - 1));
  const { data, error } = await supabase
    .from("production_entries")
    .select(
      "id, recorded_at, production_date, staff:staff!production_entries_recorded_by_fkey(full_name), production_lines(product_id, qty_pieces, batch:batches(is_frozen))",
    )
    .eq("location_id", factoryId)
    .gte("production_date", since)
    .order("recorded_at", { ascending: false })
    .limit(200);
  if (error) fail("production records", error);
  const voided = await voidedIds(
    "production",
    data.map((e) => e.id),
  );
  return data.map((e) => ({
    id: e.id,
    recordedAt: e.recorded_at,
    recordedBy: e.staff?.full_name ?? "",
    productionDate: e.production_date,
    lines: e.production_lines.map((l) => ({
      productId: l.product_id,
      qtyPieces: l.qty_pieces ?? 0,
      frozen: l.batch?.is_frozen ?? false,
    })),
    voided: voided.has(e.id),
  }));
}
