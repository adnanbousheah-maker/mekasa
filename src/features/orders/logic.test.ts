import { describe, expect, it } from "vitest";
import {
  batchKey,
  byReceiveGroup,
  asWholeCakes,
  createDispatchSchema,
  createRequestSchema,
  fairAllocate,
  fefoAllocate,
  itemsPhrase,
  manualAllocate,
  forgottenItems,
  orderTarget,
  linesSummary,
  receiptDifference,
  requestShortages,
  shortagesUpTo,
  requestVsDispatch,
  suggestQuantity,
} from "./logic";

const id = "11111111-1111-4111-8111-111111111111";

describe("asWholeCakes", () => {
  it("rounds loose pieces up to a whole cake", () => {
    expect(asWholeCakes({ wholeCakes: 2, loosePieces: 3 }, 10)).toEqual({ wholeCakes: 3, loosePieces: 0 });
    expect(asWholeCakes({ wholeCakes: 0, loosePieces: 25 }, 10)).toEqual({ wholeCakes: 3, loosePieces: 0 });
  });

  it("leaves whole cakes and pieces-only products alone", () => {
    expect(asWholeCakes({ wholeCakes: 4, loosePieces: 0 }, 10)).toEqual({ wholeCakes: 4, loosePieces: 0 });
    expect(asWholeCakes({ wholeCakes: 0, loosePieces: 6 }, null)).toEqual({ wholeCakes: 0, loosePieces: 6 });
  });
});

describe("suggestQuantity", () => {
  it("rounds cakes up and keeps pieces for pieces-only products", () => {
    expect(suggestQuantity(200, 135, 10)).toEqual({ wholeCakes: 7, loosePieces: 0, suggestedPieces: 65 });
    expect(suggestQuantity(20, 7, null)).toEqual({ wholeCakes: 0, loosePieces: 13, suggestedPieces: 13 });
  });
  it("suggests nothing when stock is at or above par, or no par", () => {
    expect(suggestQuantity(200, 250, 10).suggestedPieces).toBe(0);
    expect(suggestQuantity(undefined, 0, 10).suggestedPieces).toBe(0);
    // ستوك سالب (تالف أكثر من الجرد) بينحسب صفر
    expect(suggestQuantity(20, -5, 10)).toEqual({ wholeCakes: 2, loosePieces: 0, suggestedPieces: 20 });
  });
});

describe("fefoAllocate", () => {
  const batches = [
    { productionDate: "2026-10-22", available: 40 },
    { productionDate: "2026-10-19", available: 20 },
    { productionDate: "2026-10-16", available: 10, expired: true },
  ];

  it("takes the oldest usable batch first and skips expired ones", () => {
    expect(fefoAllocate(batches, 30)).toEqual({
      allocations: [
        { productionDate: "2026-10-19", frozen: false, qty: 20 },
        { productionDate: "2026-10-22", frozen: false, qty: 10 },
      ],
      short: 0,
      override: false,
    });
  });

  it("flags an override when a newer batch is picked first", () => {
    const result = fefoAllocate(batches, 10, "2026-10-22");
    expect(result.allocations).toEqual([{ productionDate: "2026-10-22", frozen: false, qty: 10 }]);
    expect(result.override).toBe(true);
  });

  it("is not an override when the older batch is used up anyway", () => {
    expect(fefoAllocate(batches, 60, "2026-10-22").override).toBe(false);
  });

  it("reports what is missing", () => {
    expect(fefoAllocate(batches, 70).short).toBe(10);
  });
});

describe("comparisons", () => {
  it("describes request vs dispatch as information", () => {
    expect(requestVsDispatch(3, 3)).toBeNull();
    expect(requestVsDispatch(2, 3)).toBe("زيادة 1");
    expect(requestVsDispatch(2, 1)).toBe("أقل 1");
    expect(requestVsDispatch(2, 0)).toBe("ما طلع");
    expect(requestVsDispatch(null, 2)).toBe("إضافي");
    expect(requestVsDispatch(0, 0)).toBeNull();
  });

  it("describes dispatch vs receipt as a problem", () => {
    expect(receiptDifference(3, 3, 10)).toBeNull();
    expect(receiptDifference(3, 2, 10)).toBe("ناقص كيكة");
    expect(receiptDifference(10, 13, null)).toBe("زايد 3 قطع");
  });

  it("summarizes lines", () => {
    expect(
      linesSummary([
        { wholeCakes: 3, loosePieces: 0 },
        { wholeCakes: 0, loosePieces: 8 },
        { wholeCakes: 0, loosePieces: 0 },
      ]),
    ).toBe("2 صنف · 3 كيكات · 8 قطع");
  });
});

describe("fairAllocate", () => {
  const batch = (productionDate: string, available: number, expired = false) => ({
    productionDate,
    available,
    expired,
  });

  it("shares the old batch by need instead of giving it all to the first branch", () => {
    const { byLine, short } = fairAllocate(
      [batch("2026-10-22", 30), batch("2026-10-25", 100), batch("2026-10-18", 10, true)],
      [
        { key: "swf", qty: 40 },
        { key: "jbh", qty: 20 },
      ],
    );
    expect(short).toBe(0);
    expect(byLine.get("swf")).toEqual([
      { productionDate: "2026-10-22", frozen: false, qty: 20 },
      { productionDate: "2026-10-25", frozen: false, qty: 20 },
    ]);
    expect(byLine.get("jbh")).toEqual([
      { productionDate: "2026-10-22", frozen: false, qty: 10 },
      { productionDate: "2026-10-25", frozen: false, qty: 10 },
    ]);
  });

  it("gives leftover cakes to the largest fraction, so a small branch still gets its share", () => {
    const { byLine } = fairAllocate(
      [batch("2026-10-24", 20), batch("2026-10-25", 100)],
      [
        { key: "swf", qty: 40 },
        { key: "jbh", qty: 20 },
      ],
      10,
    );
    // كيكتين قديمات: الصويفية 1.33 والجبيهة 0.67، فكل وحدة بتاخذ وحدة
    expect(byLine.get("swf")![0]).toEqual({ productionDate: "2026-10-24", frozen: false, qty: 10 });
    expect(byLine.get("jbh")![0]).toEqual({ productionDate: "2026-10-24", frozen: false, qty: 10 });
  });

  it("spreads leftover units evenly", () => {
    const { byLine } = fairAllocate(
      [batch("2026-10-22", 5), batch("2026-10-25", 10)],
      [
        { key: "a", qty: 3 },
        { key: "b", qty: 3 },
        { key: "c", qty: 3 },
      ],
    );
    const old = ["a", "b", "c"].map(
      (k) => byLine.get(k)!.find((x) => x.productionDate === "2026-10-22")?.qty ?? 0,
    );
    expect(old.reduce((s, x) => s + x, 0)).toBe(5);
    expect(Math.max(...old) - Math.min(...old)).toBeLessThanOrEqual(1);
    for (const k of ["a", "b", "c"]) expect(byLine.get(k)!.reduce((s, x) => s + x.qty, 0)).toBe(3);
  });

  it("splits whole cakes when every line is whole cakes", () => {
    const { byLine } = fairAllocate(
      [batch("2026-10-24", 20), batch("2026-10-25", 40)],
      [
        { key: "swf", qty: 40 },
        { key: "jbh", qty: 20 },
      ],
      10,
    );
    // بالقطع كان رح يطلع 14 و6 من القديم؛ بالكيكة 1 و1
    for (const parts of byLine.values()) for (const p of parts) expect(p.qty % 10).toBe(0);
    expect(byLine.get("swf")!.reduce((s, x) => s + x.qty, 0)).toBe(40);
    expect(byLine.get("jbh")!.reduce((s, x) => s + x.qty, 0)).toBe(20);
  });

  it("falls back to pieces when a batch holds a broken cake", () => {
    const { short } = fairAllocate(
      [batch("2026-10-24", 15), batch("2026-10-25", 5)],
      [{ key: "a", qty: 20 }],
      10,
    );
    expect(short).toBe(0);
  });

  it("reports what is short and skips empty lines", () => {
    const { byLine, short } = fairAllocate(
      [batch("2026-10-25", 10)],
      [
        { key: "a", qty: 8 },
        { key: "b", qty: 0 },
        { key: "c", qty: 8 },
      ],
    );
    expect(short).toBe(6);
    expect(byLine.get("b")).toEqual([]);
    expect(byLine.get("a")![0].qty + byLine.get("c")![0].qty).toBe(10);
  });
});

describe("orderTarget", () => {
  it("prefers the usual consumption, then par", () => {
    expect(orderTarget(35, 20)).toBe(35);
    expect(orderTarget(0, 20)).toBe(0);
    expect(orderTarget(null, 20)).toBe(20);
    expect(orderTarget(null, null)).toBeUndefined();
  });

  it("uses tomorrow's minimum plus 25%, up to a whole cake (20 Nov)", () => {
    // 14 كيكة × 1.25 = 17.5 ← 18 كيكة
    expect(orderTarget(35, 20, 140, 10)).toBe(180);
    // 260 × 1.25 = 325 ← 33 كيكة
    expect(orderTarget(null, null, 260, 10)).toBe(330);
    // قدرة قادر 6 قطع: 30 × 1.25 = 37.5 ← 7 كيكات = 42
    expect(orderTarget(null, null, 30, 6)).toBe(42);
    // قطع بس: 8 × 1.25 = 10
    expect(orderTarget(12, 20, 8, null)).toBe(10);
    expect(orderTarget(35, 20, null, 10)).toBe(35);
  });
});

describe("forgottenItems", () => {
  it("lists suggested items left at zero", () => {
    const products = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    const rows = {
      a: { wholeCakes: 0, loosePieces: 0, suggestedPieces: 20 },
      b: { wholeCakes: 1, loosePieces: 0, suggestedPieces: 20 },
      c: { wholeCakes: 0, loosePieces: 0, suggestedPieces: 0 },
    };
    expect(forgottenItems(products, rows).map((p) => p.id)).toEqual(["a"]);
  });
});

describe("schemas", () => {
  it("drops empty request lines and needs at least one", () => {
    const parsed = createRequestSchema.parse({
      lines: [
        { productId: id, wholeCakes: 2, loosePieces: 0 },
        { productId: id, wholeCakes: 0, loosePieces: 0 },
      ],
    });
    expect(parsed.lines).toHaveLength(1);
    expect(
      createRequestSchema.safeParse({ lines: [{ productId: id, wholeCakes: 0, loosePieces: 0 }] }).error
        ?.issues[0]?.message,
    ).toBe("اختار صنف واحد على الأقل");
  });

  it("needs a destination for a dispatch", () => {
    expect(createDispatchSchema.safeParse({ toLocationId: "", lines: [] }).error?.issues[0]?.message).toBe(
      "اختار الوجهة",
    );
    expect(
      createDispatchSchema.parse({
        toLocationId: id,
        lines: [{ productId: id, wholeCakes: 1, loosePieces: 0 }],
      }).confirmFefoOverride,
    ).toBe(false);
  });
});

describe("frozen batches", () => {
  const batches = [
    { productionDate: "2026-11-10", frozen: true, expiresOn: "2026-12-10", available: 30 },
    { productionDate: "2026-11-18", expiresOn: "2026-11-25", available: 20 },
    { productionDate: "2026-11-18", frozen: true, expiresOn: "2026-12-18", available: 30 },
  ];

  it("takes what expires first: fresh before frozen, then the older frozen", () => {
    expect(fefoAllocate(batches, 30)).toEqual({
      allocations: [
        { productionDate: "2026-11-18", frozen: false, qty: 20 },
        { productionDate: "2026-11-10", frozen: true, qty: 10 },
      ],
      short: 0,
      override: false,
    });
  });

  it("starting from the later frozen batch is an override", () => {
    const a = fefoAllocate(batches, 10, batchKey({ productionDate: "2026-11-18", frozen: true }));
    expect(a.allocations).toEqual([{ productionDate: "2026-11-18", frozen: true, qty: 10 }]);
    expect(a.override).toBe(true);
  });

  it("the round also goes by expiry and keeps the frozen flag", () => {
    const { byLine } = fairAllocate(batches, [{ key: "a", qty: 25 }]);
    expect(byLine.get("a")).toEqual([
      { productionDate: "2026-11-18", frozen: false, qty: 20 },
      { productionDate: "2026-11-10", frozen: true, qty: 5 },
    ]);
  });
});

describe("manualAllocate", () => {
  const b = [
    { productionDate: "2026-11-28", available: 50, expired: false },
    { productionDate: "2026-11-29", available: 30, expired: false },
  ];
  it("takes what was typed per batch", () => {
    const r = manualAllocate(b, { "2026-11-28": 50, "2026-11-29": 30 });
    expect(r.total).toBe(80);
    expect(r.override).toBe(false);
    expect(r.over).toEqual([]);
  });
  it("flags a newer batch while the older one still has stock", () => {
    const r = manualAllocate(b, { "2026-11-28": 20, "2026-11-29": 10 });
    expect(r.override).toBe(true);
    expect(r.allocations).toHaveLength(2);
  });
  it("flags more than a batch holds", () => {
    expect(manualAllocate(b, { "2026-11-29": 31 }).over).toEqual(["2026-11-29"]);
  });
});

describe("normalizeLetters", () => {
  it("keeps English letters only, upper case, sorted, once", async () => {
    const { normalizeLetters } = await import("./logic");
    expect(normalizeLetters("m k a A ب 1")).toBe("AKM");
    expect(normalizeLetters("")).toBe("");
  });
});

describe("byReceiveGroup", () => {
  it("puts each category together in product order, sauces last", () => {
    const lines = [
      { id: "sauce", kind: "sauce", category: "صوصات", sortKey: 1 },
      { id: "cup", kind: "cake", category: "كبّات", sortKey: 20 },
      { id: "cake2", kind: "cake", category: "كيك", sortKey: 5 },
      { id: "cake1", kind: "cake", category: "كيك", sortKey: 2 },
      { id: "plain", kind: "sauce", category: null, sortKey: 0 },
      { id: "loose", kind: "cake", category: null, sortKey: 99 },
    ];
    const out = byReceiveGroup(lines);
    expect(out.map((l) => l.id)).toEqual(["cake1", "cake2", "cup", "loose", "plain", "sauce"]);
    expect(out.map((l) => l.group)).toEqual(["كيك", "كيك", "كبّات", null, "الصوصات", "الصوصات"]);
  });
});

describe("requestShortages", () => {
  const line = (productId: string, qtyPieces: number, dispatchedPieces: number) => ({
    productId,
    qtyPieces,
    dispatchedPieces,
  });
  it("lists what was asked for and did not leave the factory in full", () => {
    const result = requestShortages([line("a", 20, 20), line("b", 30, 10), line("c", 5, 0), line("d", 5, 9)]);
    expect(result.map((l) => [l.productId, l.missingPieces])).toEqual([
      ["b", 20],
      ["c", 5],
    ]);
  });
  it("is empty until something leaves", () => {
    expect(requestShortages([line("a", 20, 0)])).toEqual([]);
  });
  it("counts a dispatch line that is not linked to the request line", () => {
    const extra = [
      { productId: "b", requestLineId: null, qtyPieces: 20 },
      { productId: "a", requestLineId: "x", qtyPieces: 20 },
    ];
    expect(requestShortages([line("a", 20, 20), line("b", 30, 10)], extra)).toEqual([]);
  });
});

describe("itemsPhrase", () => {
  it("counts items in natural Arabic", () => {
    expect([1, 2, 5, 11].map(itemsPhrase)).toEqual(["صنف", "صنفين", "5 أصناف", "11 صنف"]);
  });
});

describe("shortagesUpTo", () => {
  const lines = [
    { lineId: "l1", productId: "a", qtyPieces: 30, dispatchedPieces: 30 },
    { lineId: "l2", productId: "b", qtyPieces: 5, dispatchedPieces: 5 },
  ];
  const sent = (at: string, lineId: string | null, productId: string, qtyPieces: number) => ({
    dispatchedAt: at,
    lines: [{ productId, requestLineId: lineId, qtyPieces }],
  });
  const trips = [sent("2026-12-27T07:00Z", "l1", "a", 10), sent("2026-12-27T14:00Z", "l1", "a", 20)];

  it("shows on the first paper what had not left yet, and on the last one only what is still missing", () => {
    expect(
      shortagesUpTo(lines, trips, trips[0].dispatchedAt).map((l) => [l.productId, l.missingPieces]),
    ).toEqual([
      ["a", 20],
      ["b", 5],
    ]);
    expect(shortagesUpTo(lines, trips, trips[1].dispatchedAt).map((l) => l.productId)).toEqual(["b"]);
  });

  it("counts an item the factory added without linking it to the order", () => {
    const all = [...trips, sent("2026-12-27T14:00Z", null, "b", 5)];
    expect(shortagesUpTo(lines, all, "2026-12-27T14:00Z")).toEqual([]);
  });
});
