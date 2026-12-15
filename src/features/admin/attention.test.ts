import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/features/purchasing/queries", () => ({ purchasingAttention: vi.fn() }));
vi.mock("@/features/orders/queries", () => ({ loadDocuments: vi.fn() }));
vi.mock("@/features/raw/queries", () => ({ listRawMaterials: vi.fn() }));
vi.mock("@/features/reports/queries", () => ({}));
vi.mock("@/features/staff/queries", () => ({ listStaff: vi.fn() }));
vi.mock("@/features/settings/features", () => ({ getFeatures: vi.fn() }));
vi.mock("@/features/tasks/queries", () => ({ allTasksToday: vi.fn() }));
vi.mock("@/features/auth/session", () => ({ requireManager: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const { buildAlerts, AREA_LABELS } = await import("./attention");
type Data = Parameters<typeof buildAlerts>[0];

const now = new Date("2026-12-15T10:00:00Z");
const BRANCH = "b1";

function data(over: Partial<Record<keyof Data, unknown>> = {}): Data {
  return {
    now,
    today: "2026-12-15",
    countToday: "2026-12-15",
    locations: [{ id: BRANCH, name: "الصويفية", kind: "branch" }],
    products: [],
    stock: new Map(),
    par: new Map(),
    slots: [],
    batches: [],
    lastCounts: new Map(),
    yesterdayUse: [],
    weekUse: [],
    docs: { requests: [], dispatches: [] },
    alertHours: 3,
    raw: [],
    belowMin: [],
    staff: [],
    tasks: [],
    purchasing: { waiting: [] },
    heartbeat: null,
    ...over,
  } as unknown as Data;
}

const line = (over: object = {}) => ({
  productName: "Flan",
  qtyPieces: 20,
  piecesPerCake: 10,
  wholeCakes: 2,
  loosePieces: 0,
  received: null,
  ...over,
});

const dispatch = (over: object = {}) => ({
  id: "d1",
  requestId: "r1",
  status: "in_transit",
  toName: "الجبيهة",
  hoursInTransit: 4.6,
  dispatchedAt: "2026-12-15T05:00:00Z",
  isPackaging: false,
  lines: [line()],
  ...over,
});

describe("buildAlerts", () => {
  it("is empty when nothing is stuck", () => {
    expect(buildAlerts(data())).toEqual([]);
  });

  it("flags a dispatch on the road longer than the alert hours", () => {
    const alerts = buildAlerts(
      data({
        docs: {
          requests: [],
          dispatches: [
            dispatch(),
            dispatch({ id: "d2", requestId: null, hoursInTransit: 1 }),
            dispatch({ id: "d3", status: "received", hoursInTransit: 10 }),
          ],
        },
      }),
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      area: "orders",
      tone: "danger",
      title: "إخراج الجبيهة ما انستلم من 4 ساعة",
      href: "/admin/orders?filter=road&id=r1",
    });
  });

  it("uses the dispatch id when there is no request", () => {
    const [a] = buildAlerts(data({ docs: { requests: [], dispatches: [dispatch({ requestId: null })] } }));
    expect(a.href).toBe("/admin/orders?filter=road&id=d1");
  });

  it("flags an unresolved receipt difference and links to the line", () => {
    const received = { qtyPieces: 10, lineId: "rl1", resolution: null, note: "انكسرت" };
    const alerts = buildAlerts(
      data({
        docs: {
          requests: [],
          dispatches: [
            dispatch({ status: "received", lines: [line({ received })] }),
            dispatch({
              id: "d9",
              status: "received",
              lines: [line({ received: { ...received, resolution: "accepted" } })],
            }),
          ],
        },
      }),
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0].title).toBe("فرق استلام بـالجبيهة");
    expect(alerts[0].sub).toContain("انكسرت");
    expect(alerts[0].href).toBe("/admin/orders?filter=diff&id=d1#r-rl1");
  });

  it("receipt difference without a note", () => {
    const received = { qtyPieces: 10, lineId: "rl1", resolution: null, note: null };
    const [a] = buildAlerts(
      data({
        docs: { requests: [], dispatches: [dispatch({ status: "received", lines: [line({ received })] })] },
      }),
    );
    expect(a.sub).toBe("Flan: طلع 2 ك · 0 ق ووصل 1 ك · 0 ق");
  });

  it("counts raw materials below the minimum in words", () => {
    const m = (name: string, belowMin = true) => ({ name, qty: 2, minQty: 5, baseUnit: "كيلو", belowMin });
    expect(buildAlerts(data({ raw: [m("سكر"), m("طحين", false)] }))[0].title).toBe(
      "مادة وحدة تحت الحد الأدنى",
    );
    expect(buildAlerts(data({ raw: [m("سكر"), m("طحين")] }))[0].title).toBe("مادتين تحت الحد الأدنى");
    const [a] = buildAlerts(data({ raw: [m("سكر"), m("طحين"), m("زبدة"), m("بيض")] }));
    expect(a.title).toBe("4 مواد تحت الحد الأدنى");
    expect(a.sub.split(" · ")).toHaveLength(3);
    expect(a.sub).toContain("سكر 2 كيلو من 5 كيلو");
  });

  it("lists purchases still waiting and requests waiting for approval", () => {
    const alerts = buildAlerts(
      data({
        purchasing: { waiting: [{ id: "p1", number: "PO-0001", by: "ماجد", boughtOn: "2026-12-12" }] },
        docs: {
          requests: [
            { id: "q1", status: "pending_approval", fromName: "دابوق", isPackaging: false, lines: [line()] },
            { id: "q2", status: "sent", fromName: "دابوق", isPackaging: false, lines: [line()] },
          ],
          dispatches: [],
        },
      }),
    );
    expect(alerts.map((a) => a.href)).toEqual(["/purchasing/orders/p1", "/admin/orders?filter=wait&id=q1"]);
    expect(alerts[0].title).toBe("شراء PO-0001 لسا ما وصل للمستودع");
    expect(alerts[1].title).toBe("طلب دابوق بانتظار موافقتك");
  });

  it("warns about batches on their last day or expired", () => {
    const b = { productId: "p9", productName: "Flan", dayNumber: 3, qty: 25, piecesPerCake: 10 };
    const alerts = buildAlerts(
      data({
        batches: [
          { ...b, isExpired: false },
          { ...b, isExpired: true },
        ],
      }),
    );
    expect(alerts.map((a) => a.title)).toEqual([
      "دفعة رقم 3 آخر يوم بالمصنع",
      "دفعة رقم 3 خلصت مدتها بالمصنع",
    ]);
    expect(alerts[0].href).toBe("/admin/factory#p-p9");
  });

  it("warns about late counts with the last count, or none", () => {
    const slot = { locationId: BRANCH, status: "late", timeOfDay: "09:00", slotAt: "2026-12-15T06:00:00Z" };
    const [noneBefore] = buildAlerts(data({ slots: [slot, { ...slot, status: "done" }] }));
    expect(noneBefore.sub).toBe("ما في جرد قبل");
    expect(noneBefore.title).toContain("الصويفية");
    expect(noneBefore.href).toBe(`/admin/counts?location=${BRANCH}`);

    const last = {
      id: "c1",
      businessDate: "2026-12-14",
      startedAt: "2026-12-14T06:00:00Z",
      impossibleLines: 0,
      approved: false,
      locationName: "الصويفية",
    };
    const [withLast] = buildAlerts(
      data({ slots: [{ ...slot, locationId: "elsewhere" }], lastCounts: new Map([["elsewhere", last]]) }),
    );
    expect(withLast.sub).toMatch(/^آخر جرد/);
  });

  it("flags impossible numbers in today's count unless approved", () => {
    const c = {
      id: "c1",
      businessDate: "2026-12-15",
      startedAt: "2026-12-15T06:00:00Z",
      impossibleLines: 2,
      approved: false,
      locationName: "دابوق",
    };
    const alerts = buildAlerts(
      data({
        lastCounts: new Map([
          ["a", c],
          ["b", { ...c, id: "c2", approved: true }],
          ["c", { ...c, id: "c3", businessDate: "2026-12-14" }],
        ]),
      }),
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      title: "2 رقم مستحيل بجرد دابوق",
      href: "/admin/counts/c1#impossible",
    });
  });

  it("groups late tasks per location", () => {
    const t = (title: string, locationId: string, status = "late") => ({
      title,
      locationId,
      locationName: locationId === "x" ? "الصويفية" : "دابوق",
      dueTime: "10:00",
      status,
    });
    const alerts = buildAlerts(
      data({ tasks: [t("تنظيف", "x"), t("ترتيب", "x"), t("رفوف", "y"), t("زبالة", "y", "done")] }),
    );
    expect(alerts.map((a) => a.title)).toEqual(["2 مهام متأخرة بـالصويفية", 'مهمة "رفوف" متأخرة بـدابوق']);
    expect(alerts[0].href).toBe("/admin/tasks#loc-x");
  });

  it("below the minimum per location, packaging by the unit", () => {
    const items = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, qty: 5, ppc: 10 }));
    const alerts = buildAlerts(
      data({
        belowMin: [
          { locationId: "l1", locationName: "الصويفية", kind: "branch", items: items(1) },
          { locationId: "l2", locationName: "التغليف", kind: "packaging", items: items(5) },
          { locationId: "l3", locationName: "المصنع", kind: "factory", items: items(12) },
        ],
      }),
    );
    expect(alerts.map((a) => a.title)).toEqual([
      "1 صنف بـالصويفية تحت الحد الأدنى",
      "5 أصناف بـالتغليف تحت الحد الأدنى",
      "12 صنف بـالمصنع تحت الحد الأدنى",
    ]);
    expect(alerts[1].sub).toContain("P0 5 حبة");
    expect(alerts[1].sub.split(" · ")).toHaveLength(4);
    expect(alerts[2].href).toBe("/admin/locations/l3?low=1#stock");
  });

  it("below the par level only for counted branches and active products", () => {
    const products = [
      { id: "a", nameEn: "Flan", isActive: true },
      { id: "b", nameEn: "Latte", isActive: true },
      { id: "c", nameEn: "Old", isActive: false },
      { id: "d", nameEn: "NoPar", isActive: true },
    ];
    const par = new Map([
      ["a", new Map([[BRANCH, 50]])],
      ["b", new Map([[BRANCH, 50]])],
      ["c", new Map([[BRANCH, 50]])],
    ]);
    const stock = new Map([["b", new Map([[BRANCH, 60]])]]);
    const base = { products, par, stock };
    expect(buildAlerts(data(base))).toEqual([]);
    const alerts = buildAlerts(
      data({ ...base, lastCounts: new Map([[BRANCH, { businessDate: "2026-12-01" }]]) }),
    );
    expect(alerts).toEqual([
      expect.objectContaining({ tone: "info", title: "1 صنف بـالصويفية تحت الحد المطلوب", sub: "Flan" }),
    ]);
  });

  it("flags locked staff who are still active", () => {
    const alerts = buildAlerts(
      data({
        staff: [
          { id: "s1", fullName: "عمر", isActive: true, isLocked: true },
          { id: "s2", fullName: "سارة", isActive: false, isLocked: true },
          { id: "s3", fullName: "علي", isActive: true, isLocked: false },
        ],
      }),
    );
    expect(alerts).toEqual([
      expect.objectContaining({ area: "staff", title: "عمر مقفول", href: "/admin/staff/s1" }),
    ]);
  });

  it("raises 'reminders stopped' only when the heartbeat is stale", () => {
    expect(buildAlerts(data({ heartbeat: null }))).toEqual([]);
    expect(buildAlerts(data({ heartbeat: "2026-12-15T09:55:00Z" }))).toEqual([]);
    const [a] = buildAlerts(data({ heartbeat: "2026-12-15T09:30:00Z" }));
    expect(a).toMatchObject({
      area: "system",
      tone: "danger",
      title: "التذكيرات واقفة",
      href: "/admin/it/health",
    });
    expect(a.sub).toContain("30 دقيقة");
  });

  it("sorts danger, then warn, then info, keeping the order inside each", () => {
    const alerts = buildAlerts(
      data({
        products: [{ id: "a", nameEn: "Flan", isActive: true }],
        par: new Map([["a", new Map([[BRANCH, 50]])]]),
        lastCounts: new Map([[BRANCH, { businessDate: "2026-12-01" }]]),
        staff: [{ id: "s1", fullName: "عمر", isActive: true, isLocked: true }],
        raw: [{ name: "سكر", qty: 1, minQty: 2, baseUnit: "كيلو", belowMin: true }],
        heartbeat: "2026-12-15T08:00:00Z",
        docs: { requests: [], dispatches: [dispatch()] },
      }),
    );
    expect(alerts.map((a) => [a.tone, a.area])).toEqual([
      ["danger", "orders"],
      ["danger", "system"],
      ["warn", "raw"],
      ["warn", "staff"],
      ["info", "stock"],
    ]);
  });

  it("has a label for every area", () => {
    expect(Object.keys(AREA_LABELS)).toHaveLength(8);
  });
});
