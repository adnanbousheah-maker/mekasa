import "server-only";
import { requireManager, requireStaff } from "@/features/auth/session";
import { voidedIds } from "@/features/voids/queries";
import { createClient } from "@/lib/supabase/server";
import { dayNumberOf, recentDates } from "@/lib/day-number";
import { businessDate, requestDay } from "@/lib/time";
import { shiftDate, summarizeDay, type DaySummary } from "./day-summary";
import { followDay, productionAfterCount } from "./day-follow";
import { differenceItems } from "./differences";
import { buildPlan, planDay, planShortages } from "./plan";
import { treeOrder } from "@/features/lists/types";

export type ProductKind = "cake" | "packaging" | "sauce";

export interface OrderProduct {
  id: string;
  nameEn: string;
  // للبحث بالعربي
  nameAr?: string | null;
  kind: ProductKind;
  // التصنيف من القائمة (null = بدون)
  category: string | null;
  piecesPerCake: number | null;
  // وحدة الصنف اللي بيتعدّ بالحبة إذا مش قطعة/لتر (مثلاً كيلو)
  unit: string | null;
  // اسم الوحدة الكاملة إذا مش كيكة (مثلاً بوكس)
  wholeUnit: string | null;
  stockPieces: number;
  parPieces: number | undefined;
  // معدل استهلاك آخر 4 أيام من نفس يوم بكرا (null = ما في جرد بهالأيام)
  avgPieces: number | null;
  // الحد الأدنى لبكرا (حد اليوم أو العام)، للاقتراح
  minTomorrow: number | null;
}

type Db = Awaited<ReturnType<typeof createClient>>;

async function products(supabase: Db) {
  const [{ data, error }, { data: cats }, { data: categories }] = await Promise.all([
    supabase
      .from("v_products")
      .select("id, name_en, name_ar, effective_pieces_per_cake, is_active, kind, effective_shelf_life_days")
      .order("sort_order"),
    supabase.from("products").select("id, category_id, unit_label, whole_unit_label"),
    supabase
      .from("lookup_options")
      .select("id, name, parent_id, sort_order")
      .eq("list_key", "product_categories"),
  ]);
  if (error) throw new Error(`Could not load products: ${error.message}`);
  const categoryOf = new Map((cats ?? []).map((c) => [c.id, c.category_id]));
  const unitOfProduct = new Map((cats ?? []).map((c) => [c.id, c.unit_label]));
  const wholeOfProduct = new Map((cats ?? []).map((c) => [c.id, c.whole_unit_label]));
  const ordered = treeOrder(
    (categories ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      parentId: c.parent_id,
      sortOrder: c.sort_order,
    })),
  );
  const rank = new Map(ordered.map((c, i) => [c.id, i]));
  const nameOf = new Map(ordered.map((c) => [c.id, c.name]));
  const list = data.map((p) => {
    const categoryId = categoryOf.get(p.id!) ?? null;
    return {
      id: p.id!,
      nameEn: p.name_en!,
      nameAr: p.name_ar ?? null,
      piecesPerCake: p.effective_pieces_per_cake,
      isActive: p.is_active!,
      kind: p.kind!,
      unit: unitOfProduct.get(p.id!) ?? null,
      wholeUnit: wholeOfProduct.get(p.id!) ?? null,
      shelfLifeDays: p.effective_shelf_life_days ?? 7,
      category: categoryId ? (nameOf.get(categoryId) ?? null) : null,
      categoryRank: categoryId ? (rank.get(categoryId) ?? 999) : 999,
    };
  });
  // حسب التصنيف (بترتيب القائمة)، والصنف بدون تصنيف بالآخر. الترتيب جوا التصنيف متل المنيو.
  return list
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.categoryRank - b.p.categoryRank || a.i - b.i)
    .map((x) => x.p);
}

// الصوصات بعد الكيك دايماً
const saucesLast = <T extends { kind: ProductKind }>(a: T, b: T) =>
  Number(a.kind === "sauce") - Number(b.kind === "sauce");

async function namesOf(supabase: Db, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data } = await supabase
    .from("v_staff_names")
    .select("id, full_name")
    .in("id", [...new Set(ids)]);
  return new Map((data ?? []).map((s) => [s.id!, s.full_name!]));
}

/** الأصناف الفعّالة مع الموجود والحد المطلوب بفرع (للطلب وللإخراج). */
export async function productsForBranch(
  branchId: string,
  kinds: ProductKind[] = ["cake"],
): Promise<OrderProduct[]> {
  await requireStaff();
  const supabase = await createClient();
  const [all, { data, error }, mins] = await Promise.all([
    products(supabase),
    supabase.rpc("branch_suggestions", { p_branch_id: branchId }),
    supabase.rpc("branch_min_tomorrow", { p_branch_id: branchId }),
  ]);
  if (error) throw new Error(`Could not load suggestions: ${error.message}`);
  const byId = new Map(data.map((s) => [s.product_id, s]));
  const minById = new Map((mins.data ?? []).map((m) => [m.product_id, m.min_pieces]));
  return all
    .filter((p) => p.isActive && kinds.includes(p.kind))
    .sort(saucesLast)
    .map((p) => ({
      id: p.id,
      nameEn: p.nameEn,
      nameAr: p.nameAr,
      kind: p.kind,
      category: p.category,
      piecesPerCake: p.piecesPerCake,
      unit: p.unit,
      wholeUnit: p.wholeUnit,
      stockPieces: byId.get(p.id)?.stock_pieces ?? 0,
      parPieces: byId.get(p.id)?.par_pieces ?? undefined,
      avgPieces: byId.get(p.id)?.avg_pieces ?? null,
      minTomorrow: minById.get(p.id) ?? null,
    }));
}

interface DocLine {
  productId: string;
  productName: string;
  kind: ProductKind;
  unit: string | null;
  wholeUnit: string | null;
  piecesPerCake: number | null;
  wholeCakes: number;
  loosePieces: number;
  qtyPieces: number;
  // التصنيف وترتيب الصنف (حسب التصنيف ثم المنيو)، للعرض مجمّع
  category?: string | null;
  sortKey?: number;
}

export interface RequestDoc {
  id: string;
  status: "pending_approval" | "sent" | "partial" | "dispatched" | "received" | "cancelled";
  requestedAt: string;
  requestedBy: string;
  fromName: string;
  toName: string;
  requestingLocationId: string;
  // تعديل لطلب قديم (القديم انلغى)
  replacesRequestId: string | null;
  // طلب من مستودع التغليف
  isPackaging: boolean;
  // حروف (A–Z) الفرع طلبها مع الطلبية، بدون كمية ولا ستوك
  letters: string | null;
  // dispatchedPieces: اللي طلع من هالسطر لحد هلا (الطلب ممكن يطلع على دفعتين)
  lines: (DocLine & { lineId: string; suggestedPieces: number | null; dispatchedPieces: number })[];
  // أصناف كانت مقترحة والفرع بعت بدونها
  missing: {
    productId: string;
    productName: string;
    piecesPerCake: number | null;
    suggestedPieces: number;
  }[];
}

export interface DispatchDoc {
  id: string;
  kind: "replenishment" | "transfer" | "return";
  status: "in_transit" | "received" | "cancelled";
  requestId: string | null;
  fromLocationId: string;
  toLocationId: string;
  fromName: string;
  toName: string;
  dispatchedAt: string;
  dispatchedBy: string;
  driverName: string | null;
  // من مستودع التغليف
  isPackaging: boolean;
  hoursInTransit: number;
  lines: (DocLine & {
    lineId: string;
    requestLineId: string | null;
    batches: { dayNumber: number; productionDate: string; qtyPieces: number; isOverride: boolean }[];
    received: {
      wholeCakes: number;
      loosePieces: number;
      qtyPieces: number;
      note: string | null;
      lineId: string;
      resolution: string | null;
      // القرار "استلمها فرع ثاني": اسم الفرع
      resolutionBranch: string | null;
      resolutionNote: string | null;
      // تالف بالتوصيل، بالقطع
      damagedPieces: number;
    } | null;
  })[];
  receivedAt: string | null;
  receivedBy: string | null;
}

const REQUEST_COLUMNS =
  "id, status, requested_at, requested_by, requesting_location_id, replaces_request_id, letters, requesting:locations!stock_requests_requesting_location_id_fkey(name), supplying:locations!stock_requests_supplying_location_id_fkey(name, kind), stock_request_lines(id, product_id, whole_cakes, loose_pieces, qty_pieces, pieces_per_cake_snapshot, suggested_pieces, dispatch_lines(qty_pieces, dispatch:dispatches(status))), stock_request_missing(product_id, suggested_pieces)";

const DISPATCH_COLUMNS =
  "id, kind, status, request_id, from_location_id, to_location_id, dispatched_at, dispatched_by, driver_name, from:locations!dispatches_from_location_id_fkey(name, kind), to:locations!dispatches_to_location_id_fkey(name), dispatch_lines(id, product_id, request_line_id, whole_cakes, loose_pieces, qty_pieces, pieces_per_cake_snapshot, dispatch_line_batches(qty_pieces, is_fefo_override, batch:batches(production_date, day_number))), receipts(received_at, received_by, receipt_lines(id, dispatch_line_id, whole_cakes, loose_pieces, qty_pieces, note, resolution, resolution_note, damaged_pieces, resolution_location:locations(name)))";

/** الطلبات والإخراجات حسب فلتر. RLS بتخلي كل واحد يشوف اللي إله علاقة فيه بس. */
export async function loadDocuments(filter: {
  requests?: {
    requestingLocationId?: string;
    supplyingLocationId?: string;
    statuses?: RequestDoc["status"][];
    ids?: string[];
  };
  dispatches?: {
    fromLocationId?: string;
    toLocationId?: string;
    statuses?: DispatchDoc["status"][];
    ids?: string[];
    requestIds?: string[];
    // الإخراج الملغي (cancel_dispatch) ما بيبين إلا إذا انطلب (لوحة الإدارة)
    includeCancelled?: boolean;
  };
  sinceDays?: number;
  // إخراجات طلعت بهالفترة بس (بدل sinceDays)
  dispatchedBetween?: { from: string; to: string };
}): Promise<{ requests: RequestDoc[]; dispatches: DispatchDoc[] }> {
  await requireStaff();
  const supabase = await createClient();
  const since = new Date(Date.now() - (filter.sinceDays ?? 30) * 86_400_000).toISOString();

  let rq = supabase
    .from("stock_requests")
    .select(REQUEST_COLUMNS)
    .gte("requested_at", since)
    .order("requested_at", { ascending: false });
  if (filter.requests?.requestingLocationId)
    rq = rq.eq("requesting_location_id", filter.requests.requestingLocationId);
  if (filter.requests?.supplyingLocationId)
    rq = rq.eq("supplying_location_id", filter.requests.supplyingLocationId);
  if (filter.requests?.statuses) rq = rq.in("status", filter.requests.statuses);
  if (filter.requests?.ids) rq = rq.in("id", filter.requests.ids);

  let dq = supabase
    .from("dispatches")
    .select(DISPATCH_COLUMNS)
    .gte("dispatched_at", filter.dispatchedBetween?.from ?? since)
    .order("dispatched_at", { ascending: false });
  if (filter.dispatchedBetween) dq = dq.lt("dispatched_at", filter.dispatchedBetween.to);
  if (filter.dispatches?.fromLocationId) dq = dq.eq("from_location_id", filter.dispatches.fromLocationId);
  if (filter.dispatches?.toLocationId) dq = dq.eq("to_location_id", filter.dispatches.toLocationId);
  if (filter.dispatches?.statuses) dq = dq.in("status", filter.dispatches.statuses);
  if (filter.dispatches?.ids) dq = dq.in("id", filter.dispatches.ids);
  if (filter.dispatches?.requestIds) dq = dq.in("request_id", filter.dispatches.requestIds);
  if (!filter.dispatches?.includeCancelled) dq = dq.neq("status", "cancelled");

  const [requests, dispatches, allProducts] = await Promise.all([
    filter.requests ? rq : Promise.resolve({ data: [], error: null }),
    filter.dispatches ? dq : Promise.resolve({ data: [], error: null }),
    products(supabase),
  ]);
  if (requests.error) throw new Error(`Could not load requests: ${requests.error.message}`);
  if (dispatches.error) throw new Error(`Could not load dispatches: ${dispatches.error.message}`);
  const productNames = new Map(allProducts.map((p) => [p.id, p.nameEn]));
  const productSizes = new Map(allProducts.map((p) => [p.id, p.piecesPerCake]));
  const productKinds = new Map(allProducts.map((p) => [p.id, p.kind]));
  const productUnits = new Map(allProducts.map((p) => [p.id, p.unit]));
  const productWholes = new Map(allProducts.map((p) => [p.id, p.wholeUnit]));
  const productCategories = new Map(allProducts.map((p) => [p.id, p.category]));
  const productOrder = new Map(allProducts.map((p, i) => [p.id, i]));
  const placeOf = (id: string) => ({
    category: productCategories.get(id) ?? null,
    sortKey: productOrder.get(id) ?? Number.MAX_SAFE_INTEGER,
  });
  const kindOf = (id: string): ProductKind => productKinds.get(id) ?? "cake";
  const names = await namesOf(supabase, [
    ...requests.data.map((r) => r.requested_by),
    ...dispatches.data.map((d) => d.dispatched_by),
    ...dispatches.data.flatMap((d) => (d.receipts ? [d.receipts.received_by] : [])),
  ]);

  return {
    requests: requests.data.map((r) => ({
      id: r.id,
      status: r.status,
      requestedAt: r.requested_at,
      requestedBy: names.get(r.requested_by) ?? "",
      fromName: r.requesting.name,
      toName: r.supplying.name,
      requestingLocationId: r.requesting_location_id,
      replacesRequestId: r.replaces_request_id,
      isPackaging: r.supplying.kind === "packaging",
      letters: r.letters,
      lines: r.stock_request_lines.map((l) => ({
        lineId: l.id,
        productId: l.product_id,
        productName: productNames.get(l.product_id) ?? "",
        kind: kindOf(l.product_id),
        unit: productUnits.get(l.product_id) ?? null,
        wholeUnit: productWholes.get(l.product_id) ?? null,
        ...placeOf(l.product_id),
        piecesPerCake: l.pieces_per_cake_snapshot,
        wholeCakes: l.whole_cakes,
        loosePieces: l.loose_pieces,
        qtyPieces: l.qty_pieces ?? 0,
        suggestedPieces: l.suggested_pieces,
        dispatchedPieces: l.dispatch_lines
          .filter((d) => d.dispatch?.status !== "cancelled")
          .reduce((s, d) => s + (d.qty_pieces ?? 0), 0),
      })),
      missing: r.stock_request_missing.map((m) => ({
        productId: m.product_id,
        productName: productNames.get(m.product_id) ?? "",
        piecesPerCake: productSizes.get(m.product_id) ?? null,
        suggestedPieces: m.suggested_pieces,
      })),
    })),
    dispatches: dispatches.data.map((d) => {
      const receipt = d.receipts;
      const received = new Map((receipt?.receipt_lines ?? []).map((rl) => [rl.dispatch_line_id, rl]));
      return {
        id: d.id,
        kind: d.kind,
        status: d.status,
        requestId: d.request_id,
        fromLocationId: d.from_location_id,
        toLocationId: d.to_location_id,
        fromName: d.from.name,
        toName: d.to.name,
        dispatchedAt: d.dispatched_at,
        dispatchedBy: names.get(d.dispatched_by) ?? "",
        driverName: d.driver_name,
        isPackaging: d.from.kind === "packaging",
        hoursInTransit: (Date.now() - new Date(d.dispatched_at).getTime()) / 3_600_000,
        receivedAt: receipt?.received_at ?? null,
        receivedBy: receipt ? (names.get(receipt.received_by) ?? "") : null,
        lines: d.dispatch_lines.map((l) => {
          const got = received.get(l.id);
          return {
            lineId: l.id,
            productId: l.product_id,
            productName: productNames.get(l.product_id) ?? "",
            kind: kindOf(l.product_id),
            unit: productUnits.get(l.product_id) ?? null,
            wholeUnit: productWholes.get(l.product_id) ?? null,
            ...placeOf(l.product_id),
            piecesPerCake: l.pieces_per_cake_snapshot,
            wholeCakes: l.whole_cakes,
            loosePieces: l.loose_pieces,
            qtyPieces: l.qty_pieces ?? 0,
            requestLineId: l.request_line_id,
            batches: l.dispatch_line_batches
              .map((b) => ({
                dayNumber: b.batch.day_number ?? 0,
                productionDate: b.batch.production_date,
                qtyPieces: b.qty_pieces,
                isOverride: b.is_fefo_override,
              }))
              .sort((a, b) => a.productionDate.localeCompare(b.productionDate)),
            received: got
              ? {
                  lineId: got.id,
                  wholeCakes: got.whole_cakes,
                  loosePieces: got.loose_pieces,
                  qtyPieces: got.qty_pieces ?? 0,
                  note: got.note,
                  resolution: got.resolution,
                  resolutionBranch: got.resolution_location?.name ?? null,
                  resolutionNote: got.resolution_note,
                  damagedPieces: got.damaged_pieces,
                }
              : null,
          };
        }),
      };
    }),
  };
}

export interface FactoryBatchStock {
  productId: string;
  productionDate: string;
  dayNumber: number;
  available: number;
  expired: boolean;
  lastDay: boolean;
  shelfLifeDays: number;
  frozen: boolean;
  expiresOn: string;
}

/** ستوك المصنع بالدفعات (للإخراج: الكميات بتبين للإخراج، الجرد بس أعمى). */
export async function factoryBatchStock(factoryId: string): Promise<FactoryBatchStock[]> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("v_factory_batches")
    .select(
      "product_id, production_date, day_number, qty_pieces, is_expired, is_last_day, shelf_life_days, is_frozen, expires_on",
    )
    .eq("location_id", factoryId)
    .gt("qty_pieces", 0)
    .order("expires_on")
    .order("production_date");
  if (error) throw new Error(`Could not load factory batches: ${error.message}`);
  return data.map((b) => ({
    productId: b.product_id!,
    productionDate: b.production_date!,
    dayNumber: b.day_number!,
    available: b.qty_pieces!,
    expired: b.is_expired!,
    lastDay: b.is_last_day!,
    shelfLifeDays: b.shelf_life_days ?? 7,
    frozen: b.is_frozen ?? false,
    expiresOn: b.expires_on!,
  }));
}

export async function allActiveProducts(kinds: ProductKind[] = ["cake"]) {
  await requireStaff();
  const supabase = await createClient();
  return (await products(supabase)).filter((p) => p.isActive && kinds.includes(p.kind)).sort(saucesLast);
}

/** إعداد الأدمن: المصنع بيطلّع قطع ولا كيكات كاملة بس. */
export async function factoryLoosePiecesEnabled(): Promise<boolean> {
  await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("factory_loose_pieces_enabled").single();
  return data?.factory_loose_pieces_enabled ?? true;
}

/** إعداد (الأدمن أو المدير العام): المصنع بيطلّع حتى لو الستوك ما بيكفي، والناقص من دفعة اليوم. */
export async function factoryDispatchWithoutStock(): Promise<boolean> {
  await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("factory_dispatch_without_stock").single();
  return data?.factory_dispatch_without_stock ?? false;
}

export interface Destination {
  id: string;
  name: string;
  kind: "branch" | "returns_bin";
}

/** الوجهات: من المصنع للفروع، ومن الفرع للفروع الثانية (إذا التحويل مفعّل) والمرتجعات (إذا الإرجاع مفعّل). */
export async function destinationsFrom(location: { id: string; kind: string }): Promise<Destination[]> {
  await requireStaff();
  const supabase = await createClient();
  const [{ data: locations, error }, { data: settings }] = await Promise.all([
    supabase
      .from("locations")
      .select("id, name, kind, parent_location_id")
      .eq("is_active", true)
      .order("sort_order"),
    supabase.from("app_settings").select("branch_transfers_enabled, returns_enabled").single(),
  ]);
  if (error) throw new Error(`Could not load locations: ${error.message}`);
  if (location.kind === "factory" || location.kind === "packaging") {
    return locations
      .filter((l) => l.kind === "branch")
      .map((l) => ({ id: l.id, name: l.name, kind: "branch" as const }));
  }
  return [
    ...(settings?.branch_transfers_enabled
      ? locations
          .filter((l) => l.kind === "branch" && l.id !== location.id)
          .map((l) => ({ id: l.id, name: l.name, kind: "branch" as const }))
      : []),
    ...(settings?.returns_enabled
      ? locations
          .filter((l) => l.kind === "returns_bin")
          .map((l) => ({ id: l.id, name: l.name, kind: "returns_bin" as const }))
      : []),
  ];
}

/** إنتاج اليوم بالمصنع (للرسالة "سجلت اليوم الساعة 7:30: 24 كيكة")، مع الملغي معلّم. */
export async function productionToday(factoryId: string) {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("production_entries")
    .select(
      "id, recorded_at, recorded_by, production_lines(product_id, whole_cakes, loose_pieces, qty_pieces)",
    )
    .eq("location_id", factoryId)
    .eq("production_date", businessDate(new Date()))
    .order("recorded_at");
  if (error) throw new Error(`Could not load production: ${error.message}`);
  const voided = await voidedIds(
    "production",
    data.map((e) => e.id),
  );
  return data.map((e) => ({ ...e, voided: voided.has(e.id) }));
}

export function shelfDates(today: string, days: number): string[] {
  return recentDates(today, days);
}

export interface OpenReturn {
  receiptLineId: string;
  productName: string;
  piecesPerCake: number | null;
  fromName: string;
  receivedAt: string;
  remaining: number;
}

/** المرتجعات بخانة المرتجعات اللي لسا ما انقرر عليها (كلها أو جزء منها). */
export async function listOpenReturns(factoryId: string): Promise<OpenReturn[]> {
  await requireStaff();
  const supabase = await createClient();
  const { data: bins } = await supabase
    .from("locations")
    .select("id")
    .eq("kind", "returns_bin")
    .eq("parent_location_id", factoryId);
  if (!bins?.length) return [];
  const [{ data, error }, all] = await Promise.all([
    supabase
      .from("receipts")
      .select(
        "received_at, dispatch:dispatches(from:locations!dispatches_from_location_id_fkey(name)), receipt_lines(id, qty_pieces, dispatch_line:dispatch_lines(product_id, pieces_per_cake_snapshot), return_dispositions(to_stock_pieces, to_waste_pieces))",
      )
      .in(
        "location_id",
        bins.map((b) => b.id),
      )
      .order("received_at", { ascending: false }),
    products(supabase),
  ]);
  if (error) throw new Error(`Could not load returns: ${error.message}`);
  const names = new Map(all.map((p) => [p.id, p.nameEn]));
  return data.flatMap((r) =>
    r.receipt_lines
      .map((l) => ({
        receiptLineId: l.id,
        productName: names.get(l.dispatch_line.product_id) ?? "",
        piecesPerCake: l.dispatch_line.pieces_per_cake_snapshot,
        fromName: r.dispatch.from.name,
        receivedAt: r.received_at,
        remaining:
          (l.qty_pieces ?? 0) -
          l.return_dispositions.reduce((s, d) => s + d.to_stock_pieces + d.to_waste_pieces, 0),
      }))
      .filter((l) => l.remaining > 0),
  );
}

/**
 * طلبيات يوم من المصنع (بتاريخ الطلب بتوقيت عمّان، بدون الملغية)، مجمّعة حسب الصنف.
 * افتراضياً اللي لسا ما طلع بس (6 ديسمبر): الطلب اللي طلع كله بينشال، واللي طلع جزء منه بيبين
 * الباقي. `all` = كل اللي انطلب بهاليوم زي ما انطلب.
 * الأدمن بيشوف الكل، وموظفين المصنع طلبات مصنعهم (RLS).
 */
export async function ordersOfDay(date: string, opts: { all?: boolean } = {}): Promise<DaySummary> {
  await requireStaff();
  const all = opts.all ?? false;
  const supabase = await createClient();
  const [{ data, error }, catalog] = await Promise.all([
    supabase
      .from("stock_requests")
      .select(
        "id, status, requested_at, requesting_location_id, letters, requesting:locations!stock_requests_requesting_location_id_fkey(name), supplying:locations!stock_requests_supplying_location_id_fkey(kind), stock_request_lines(product_id, qty_pieces, dispatch_lines(qty_pieces, dispatch:dispatches(status)))",
      )
      .gte("requested_at", `${shiftDate(date, -1)}T00:00:00Z`)
      .lt("requested_at", `${shiftDate(date, 2)}T00:00:00Z`)
      .neq("status", "cancelled"),
    products(supabase),
  ]);
  if (error) throw new Error(`Could not load the day's requests: ${error.message}`);
  const ofDay = data.filter(
    (r) => r.supplying.kind === "factory" && requestDay(new Date(r.requested_at)) === date,
  );
  const requests = all ? ofDay : ofDay.filter((r) => r.status === "sent" || r.status === "partial");
  const perRequest = requests.map((r) => ({
    r,
    lines: r.stock_request_lines.map((l) => {
      const sent = l.dispatch_lines
        .filter((d) => d.dispatch?.status !== "cancelled")
        .reduce((s, d) => s + (d.qty_pieces ?? 0), 0);
      const asked = l.qty_pieces ?? 0;
      return {
        branchId: r.requesting_location_id,
        branchName: r.requesting.name,
        productId: l.product_id,
        qtyPieces: all || r.status === "sent" ? asked : Math.max(0, asked - sent),
      };
    }),
  }));
  // طلب جزئي ما ضل منه شي (الحالة لسا ما تحدّثت) ما بينعدّ
  const kept = all ? perRequest : perRequest.filter((x) => x.lines.some((l) => l.qtyPieces > 0));
  const counted = kept.map((x) => x.r);
  const lines = kept.flatMap((x) => x.lines);
  const perBranch = new Map<string, { name: string; count: number }>();
  for (const r of counted) {
    const b = perBranch.get(r.requesting_location_id) ?? { name: r.requesting.name, count: 0 };
    perBranch.set(r.requesting_location_id, { ...b, count: b.count + 1 });
  }
  const summary = summarizeDay(
    lines,
    catalog.filter((p) => p.kind === "cake" || p.kind === "sauce"),
    counted.length,
  );
  return {
    ...summary,
    repeated: [...perBranch.values()].filter((b) => b.count > 1),
    all,
    hidden: ofDay.length - counted.length,
    letters: counted.flatMap((r) => (r.letters ? [{ name: r.requesting.name, letters: r.letters }] : [])),
  };
}

/**
 * الطلبات اللي بتستنى إخراج: الجديدة، واللي طلع منها جزء (30 نوفمبر: بتضل مهما كان يومها لحد ما
 * يطلع الباقي أو حدا يسكّرها). أسطر اللي طلع منها جزء بتصير الباقي بس، واللي خلص بينشال.
 */
export function openForDispatch(requests: RequestDoc[]): RequestDoc[] {
  return requests
    .filter((r) => r.status === "sent" || r.status === "partial")
    .map((r) =>
      r.status === "sent"
        ? r
        : {
            ...r,
            lines: r.lines.flatMap((l) => {
              const left = l.qtyPieces - l.dispatchedPieces;
              if (left <= 0) return [];
              const ppc = l.piecesPerCake;
              return [
                {
                  ...l,
                  qtyPieces: left,
                  wholeCakes: ppc ? Math.floor(left / ppc) : 0,
                  loosePieces: ppc ? left % ppc : left,
                },
              ];
            }),
          },
    )
    .filter((r) => r.lines.length > 0);
}

/**
 * خطة إنتاج يوم (27 ديسمبر): الحد الأدنى بالمصنع لهاليوم + نواقص طلبية اليوم (plan.ts).
 * لموظفين المصنع والإدارة (RLS بتخلي المصنع يشوف طلباته بس).
 */
export async function productionPlan(date: string) {
  await requireStaff();
  const supabase = await createClient();
  const { data: factory, error } = await supabase
    .from("locations")
    .select("id")
    .eq("kind", "factory")
    .limit(1)
    .single();
  if (error) throw new Error(`Could not load the factory: ${error.message}`);
  const current = date >= planDay(new Date());
  const [requests, mins, dailyMins, entries, batches, older, ledger, catalog] = await Promise.all([
    supabase
      .from("stock_requests")
      .select(
        "id, status, requested_at, requesting_location_id, requesting:locations!stock_requests_requesting_location_id_fkey(name), stock_request_lines(product_id, qty_pieces), dispatches(id, status, dispatched_at, dispatch_lines(product_id, qty_pieces))",
      )
      .eq("supplying_location_id", factory.id)
      .in("status", ["sent", "partial", "dispatched", "received"])
      .gte("requested_at", `${shiftDate(date, -1)}T00:00:00Z`)
      .lt("requested_at", `${shiftDate(date, 1)}T00:00:00Z`)
      .order("requested_at"),
    supabase.from("par_levels").select("product_id, min_pieces").eq("location_id", factory.id),
    supabase
      .from("par_level_daily_min")
      .select("product_id, min_pieces")
      .eq("location_id", factory.id)
      .eq("weekday", dayNumberOf(date)),
    supabase
      .from("production_entries")
      .select("id, production_lines(product_id, qty_pieces)")
      .eq("location_id", factory.id)
      .eq("production_date", date),
    current ? factoryBatchStock(factory.id) : Promise.resolve([]),
    // طلبات أقدم لسا مفتوحة: باقيها مش محسوب بالخطة، فمنبّه عليها
    supabase
      .from("stock_requests")
      .select("requested_at")
      .eq("supplying_location_id", factory.id)
      .in("status", ["sent", "partial"])
      .lt("requested_at", `${date}T00:00:00Z`),
    supabase.rpc("factory_remaining", { p_date: date }),
    products(supabase),
  ]);
  for (const r of [requests, mins, dailyMins, entries, older, ledger])
    if (r.error) throw new Error(`Could not load the production plan: ${r.error.message}`);

  const voided = await voidedIds(
    "production",
    entries.data!.map((e) => e.id),
  );
  const produced = new Map<string, number>();
  for (const l of entries.data!.filter((e) => !voided.has(e.id)).flatMap((e) => e.production_lines))
    produced.set(l.product_id, (produced.get(l.product_id) ?? 0) + (l.qty_pieces ?? 0));
  // المنتهي بيوم الخطة ما بيطلع (خطة بكرا: اللي بينتهي بكرا)
  const usable = batches.filter((b) => b.expiresOn > date);
  // المتبقي من الأيام اللي قبل، وقديش طلع منه بكل إخراج بهاليوم
  const remaining = new Map<string, number>();
  const oldOut = new Map<string, number>();
  for (const r of ledger.data!) {
    if (r.dispatch_id) oldOut.set(`${r.dispatch_id}:${r.product_id}`, r.qty_pieces);
    else remaining.set(r.product_id, r.qty_pieces);
  }
  // حد هاليوم إذا محدد، وإلا العام (متل v_below_min)
  const min = new Map(mins.data!.map((m) => [m.product_id, m.min_pieces ?? 0]));
  for (const m of dailyMins.data!) if (m.min_pieces !== null) min.set(m.product_id, m.min_pieces);

  const makeable = catalog.filter((p) => p.isActive && (p.kind === "cake" || p.kind === "sauce"));
  const sorted = [...makeable].sort(saucesLast);
  const sizes = new Map(makeable.map((p) => [p.id, p.piecesPerCake]));
  const lines = (list: { product_id: string; qty_pieces: number | null }[]) =>
    list.map((l) => ({ productId: l.product_id, qtyPieces: l.qty_pieces ?? 0 }));
  const ofDay = requests.data!.filter((r) => planDay(new Date(r.requested_at)) === date);
  const {
    lines: shortages,
    expected,
    remainingShift,
  } = planShortages(
    date,
    ofDay.map((r) => ({
      branchId: r.requesting_location_id,
      branchName: r.requesting.name,
      requestedAt: r.requested_at,
      open: r.status === "sent" || r.status === "partial",
      lines: lines(r.stock_request_lines),
      dispatches: r.dispatches
        .filter((d) => d.status !== "cancelled")
        .map((d) => ({ id: d.id, at: d.dispatched_at, lines: lines(d.dispatch_lines) })),
    })),
    (id) => usable.filter((b) => b.productId === id),
    (id) => sizes.get(id) ?? null,
    (dispatchId, productId) => oldOut.get(`${dispatchId}:${productId}`) ?? 0,
  );
  for (const [id, qty] of remainingShift) remaining.set(id, (remaining.get(id) ?? 0) + qty);
  return {
    rows: buildPlan(sorted, min, shortages, produced, remaining),
    byBranch: summarizeDay(shortages, sorted, 0),
    // في طلبات لسا ما طلع منها شي، فنواقصها تقدير من الموجود
    expected,
    // ما وصل ولا طلب لهاليوم لسا، فالمتبقي هو كل الموجود
    noOrders: current && ofDay.length === 0,
    recorded: produced.size > 0,
    olderOpen: older.data!.filter((r) => planDay(new Date(r.requested_at)) < date).length,
  };
}
export type ProductionPlan = Awaited<ReturnType<typeof productionPlan>>;

/** متابعة يوم للإدارة: إنتاج المصنع، اللي طلع منه للفروع، واللي استلموه (بتاريخ عمّان). */
export async function dayFollowUp(date: string) {
  await requireManager();
  const supabase = await createClient();
  const { data: factory, error } = await supabase
    .from("locations")
    .select("id")
    .eq("kind", "factory")
    .limit(1)
    .single();
  if (error) throw new Error(`Could not load the factory: ${error.message}`);
  const [{ dispatches }, entries, counts, voidedProduction, voidedCounts, catalog] = await Promise.all([
    loadDocuments({
      dispatches: {},
      dispatchedBetween: {
        from: `${shiftDate(date, -1)}T00:00:00Z`,
        to: `${shiftDate(date, 2)}T00:00:00Z`,
      },
    }),
    supabase
      .from("production_entries")
      .select(
        "id, recorded_at, staff:staff!production_entries_recorded_by_fkey(full_name), production_lines(product_id, qty_pieces)",
      )
      .eq("location_id", factory.id)
      .eq("production_date", date)
      .order("recorded_at"),
    supabase
      .from("stock_counts")
      .select("id, started_at, staff:staff!stock_counts_counted_by_fkey(full_name)")
      .eq("location_id", factory.id)
      .eq("business_date", date)
      .eq("status", "confirmed")
      .eq("scope", "stock")
      .order("started_at", { ascending: false }),
    voidedIds("production"),
    voidedIds("count"),
    products(supabase),
  ]);
  if (entries.error) throw new Error(`Could not load production: ${entries.error.message}`);
  if (counts.error) throw new Error(`Could not load the factory count: ${counts.error.message}`);
  const ofDay = dispatches.filter((d) => businessDate(new Date(d.dispatchedAt)) === date);
  const production = entries.data.filter((e) => !voidedProduction.has(e.id));
  const count = counts.data.find((c) => !voidedCounts.has(c.id)) ?? null;
  const cakeMoves = ofDay.filter((d) => d.fromLocationId === factory.id && d.kind === "replenishment");
  return {
    follow: followDay(
      catalog.filter((p) => p.kind === "cake" || p.kind === "sauce"),
      production.flatMap((e) =>
        e.production_lines.map((l) => ({ productId: l.product_id, qtyPieces: l.qty_pieces ?? 0 })),
      ),
      cakeMoves,
    ),
    // الفروقات من كل الإخراجات (التغليف والتحويل كمان)
    differences: differenceItems(ofDay),
    production: production.map((e) => ({ at: e.recorded_at, by: e.staff?.full_name ?? "" })),
    count: count ? { id: count.id, at: count.started_at, by: count.staff?.full_name ?? "" } : null,
    lateProduction: productionAfterCount(
      count?.started_at ?? null,
      production.map((e) => e.recorded_at),
    ),
  };
}
