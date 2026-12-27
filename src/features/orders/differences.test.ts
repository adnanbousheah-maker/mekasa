import { describe, expect, it } from "vitest";
import { followDay, productionAfterCount } from "./day-follow";
import { decisionLabel, differenceItems, docAmount } from "./differences";
import type { DispatchDoc } from "./queries";

type Line = DispatchDoc["lines"][number];
const line = (qty: number, got: number | null, over: Partial<Line> = {}, resolution: string | null = null) =>
  ({
    lineId: `l${qty}`,
    productId: "flan",
    productName: "Flan",
    kind: "cake",
    unit: null,
    wholeUnit: null,
    piecesPerCake: 10,
    qtyPieces: qty,
    received:
      got === null
        ? null
        : {
            lineId: `r${qty}`,
            qtyPieces: got,
            note: null,
            resolution,
            resolutionBranch: resolution === "other_branch" ? "دابوق" : null,
            resolutionNote: null,
          },
    ...over,
  }) as Line;
const dispatch = (lines: Line[], over: Partial<DispatchDoc> = {}) =>
  ({
    id: "d1",
    kind: "replenishment",
    status: "received",
    fromLocationId: "fac",
    fromName: "المصنع",
    toLocationId: "jbh",
    toName: "الجبيهة",
    isPackaging: false,
    receivedAt: "2026-12-27T09:00:00Z",
    lines,
    ...over,
  }) as DispatchDoc;

describe("docAmount", () => {
  it("uses the unit people know", () => {
    expect(docAmount(20, line(20, 20))).toBe("كيكتين");
    expect(docAmount(3, line(3, 3, { kind: "sauce", piecesPerCake: null }))).toBe("3 لتر");
    expect(docAmount(5, line(5, 5, { piecesPerCake: null }), true)).toBe("5 حبة");
    expect(docAmount(36, line(36, 36, { piecesPerCake: 36, wholeUnit: "بوكس" }))).toBe("بوكس");
  });
});

describe("decisionLabel", () => {
  it("says where the difference went", () => {
    const got = { resolution: "other_branch", resolutionBranch: "دابوق" };
    expect(decisionLabel(got, true, "المصنع")).toBe("استلمها دابوق");
    expect(decisionLabel(got, false, "المصنع")).toBe("جاي من حصة دابوق");
    expect(decisionLabel({ resolution: "not_sent" }, true, "المصنع")).toBe("ما طلعت من المصنع");
    expect(decisionLabel({ resolution: "not_sent" }, false, "المصنع")).toBe("طلعت زيادة من المصنع");
    expect(decisionLabel({ resolution: "waste" }, true, "المصنع")).toBe("اعتُمد تالف");
    expect(decisionLabel({ resolution: "review" }, true, "المصنع")).toBe("للمراجعة");
    expect(decisionLabel({ resolution: "resolved" }, true, "المصنع")).toBe("معتمد");
    expect(decisionLabel({ resolution: null }, true, "المصنع")).toBeNull();
  });
});

describe("differenceItems", () => {
  it("lists only real differences, the open ones first", () => {
    const items = differenceItems([
      dispatch([line(30, 20, {}, "other_branch"), line(20, 0), line(10, 10), line(40, 50)]),
      dispatch([line(50, null)], { status: "in_transit" }),
    ]);
    expect(items.map((i) => [i.lineId, i.short, i.diff, i.got, i.decision])).toEqual([
      ["r20", true, "كيكتين", "ولا شي", null],
      ["r40", false, "كيكة", "5 كيكات", null],
      ["r30", true, "كيكة", "كيكتين", "استلمها دابوق"],
    ]);
  });
});

describe("followDay", () => {
  const flan = { id: "flan", nameEn: "Flan", piecesPerCake: 10, kind: "cake" };
  const latte = { id: "latte", nameEn: "Latte", piecesPerCake: 10, kind: "cake" };

  it("puts production, what left and what arrived side by side", () => {
    const day = followDay(
      [flan, latte, { ...flan, id: "none" }],
      [
        { productId: "flan", qtyPieces: 50 },
        { productId: "flan", qtyPieces: 10 },
        { productId: "latte", qtyPieces: 20 },
      ],
      [
        dispatch([line(30, 20)]),
        dispatch([line(10, null)], { status: "in_transit", receivedAt: null }),
        dispatch([line(20, 20)], { toLocationId: "swf", toName: "الصويفية" }),
        dispatch([line(20, 20, { productId: "box" })]),
      ],
    );
    expect(day.rows.map((r) => [r.product.id, r.produced, r.sent, r.received])).toEqual([
      ["flan", 60, 60, 40],
      ["latte", 20, 0, 0],
    ]);
    expect(day.rows[0].byBranch.get("jbh")).toEqual({ sent: 40, received: 20, onRoad: true, open: true });
    expect(
      day.branches.map((b) => [b.name, b.sent.cakes, b.received.cakes, b.onRoad, b.openDifferences]),
    ).toEqual([
      ["الصويفية", 2, 2, 0, 0],
      ["الجبيهة", 4, 2, 1, 1],
    ]);
    expect(day.produced.cakes).toBe(8);
  });
});

describe("productionAfterCount", () => {
  it("finds production recorded after the count started", () => {
    const count = "2026-12-25T12:00:00Z";
    expect(productionAfterCount(count, ["2026-12-25T11:00:00Z"])).toBeNull();
    expect(productionAfterCount(count, ["2026-12-25T13:00:00+00:00", "2026-12-25T12:18:00Z"])).toBe(
      "2026-12-25T12:18:00Z",
    );
    expect(productionAfterCount(null, ["2026-12-25T12:18:00Z"])).toBeNull();
  });
});
