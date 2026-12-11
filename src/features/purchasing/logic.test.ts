import { describe, expect, it } from "vitest";
import {
  enteredAmount,
  isLate,
  isShortage,
  lastReceiptDays,
  orderShareText,
  purchaseOrderSchema,
  purchaseRequestSchema,
  remainingEntry,
  suggestOrder,
  supplierPerformance,
} from "./logic";

const sack = { id: "11111111-1111-4111-8111-111111111111", name: "شوال", factor: 50 };
const bag = { id: "22222222-2222-4222-8222-222222222222", name: "كيس", factor: 25 };

describe("suggestOrder", () => {
  it("rounds up to the biggest pack", () => {
    expect(suggestOrder({ minQty: 100, qty: 60, onTheWay: 0 }, [bag, sack])).toEqual({
      unitId: sack.id,
      qty: 3,
      base: 150,
    });
  });
  it("subtracts what is on the way", () => {
    expect(suggestOrder({ minQty: 100, qty: 60, onTheWay: 100 }, [sack])).toEqual({
      unitId: sack.id,
      qty: 1,
      base: 50,
    });
  });
  it("returns null when nothing is needed", () => {
    expect(suggestOrder({ minQty: 10, qty: 20, onTheWay: 0 }, [])).toBeNull();
    expect(suggestOrder({ minQty: 0, qty: 0, onTheWay: 0 }, [])).toBeNull();
  });
  it("uses the base unit without packs", () => {
    expect(suggestOrder({ minQty: 5, qty: 2.5, onTheWay: 0 }, [])).toEqual({ unitId: null, qty: 8, base: 8 });
  });
});

describe("isLate / isShortage", () => {
  it("late only when open and past the day", () => {
    expect(isLate({ status: "sent", expectedOn: "2026-12-10" }, "2026-12-11")).toBe(true);
    expect(isLate({ status: "partly_received", expectedOn: "2026-12-11" }, "2026-12-11")).toBe(false);
    expect(isLate({ status: "received", expectedOn: "2026-12-01" }, "2026-12-11")).toBe(false);
    expect(isLate({ status: "sent", expectedOn: null }, "2026-12-11")).toBe(false);
  });
  it("shortage when below min or 3 days left", () => {
    expect(isShortage({ belowMin: true, daysLeft: null })).toBe(true);
    expect(isShortage({ belowMin: false, daysLeft: 3 })).toBe(true);
    expect(isShortage({ belowMin: false, daysLeft: 4 })).toBe(false);
    expect(isShortage({ belowMin: false, daysLeft: null })).toBe(false);
  });
});

describe("remainingEntry", () => {
  it("keeps the pack when the rest is whole packs", () => {
    expect(remainingEntry({ qtyBase: 150, received: 50, unitId: sack.id, factor: 50 })).toEqual({
      unitId: sack.id,
      qty: 2,
    });
  });
  it("falls back to the base unit", () => {
    expect(remainingEntry({ qtyBase: 150, received: 70, unitId: sack.id, factor: 50 })).toEqual({
      unitId: null,
      qty: 80,
    });
    expect(remainingEntry({ qtyBase: 10, received: 12, unitId: null, factor: 1 })).toEqual({
      unitId: null,
      qty: 0,
    });
  });
});

describe("text", () => {
  it("enteredAmount", () => {
    expect(enteredAmount({ qty: 3, unitName: "شوال" }, 150, "كيلو")).toContain("3 شوال");
    expect(enteredAmount({ qty: 3, unitName: null }, 12, "كيلو")).toContain("12");
  });
  it("orderShareText", () => {
    const text = orderShareText({
      number: "PO-0001",
      supplierName: "الأمل",
      expectedOn: "2026-12-12",
      note: "الصبح",
      lines: [{ name: "سكر", qty: 3, unitName: "شوال", baseUnit: "كيلو" }],
    });
    expect(text).toContain("PO-0001");
    expect(text).toContain("• سكر: 3 شوال");
    expect(text).toContain("التوصيل: 2026-12-12");
    expect(text).toContain("ملاحظة: الصبح");
  });
});

describe("supplierPerformance", () => {
  it("counts orders, on time, late and fill rate", () => {
    const stats = supplierPerformance(
      [
        {
          supplierName: "أ",
          status: "received",
          expectedOn: "2026-12-05",
          lastReceiptDay: "2026-12-05",
          lines: [{ qtyBase: 10, received: 10 }],
        },
        {
          supplierName: "أ",
          status: "closed",
          expectedOn: null,
          lastReceiptDay: null,
          lines: [{ qtyBase: 10, received: 5 }],
        },
        {
          supplierName: "ب",
          status: "sent",
          expectedOn: "2026-12-01",
          lastReceiptDay: null,
          lines: [{ qtyBase: 4, received: 0 }],
        },
        { supplierName: "ج", status: "draft", expectedOn: null, lastReceiptDay: null, lines: [] },
      ],
      "2026-12-11",
    );
    expect(stats.map((s) => s.supplier)).toEqual(["أ", "ب"]);
    expect(stats[0]).toMatchObject({ orders: 2, complete: 1, short: 1, onTime: 1, timed: 1, late: 0 });
    expect(stats[0].fillRate).toBeCloseTo(0.75);
    expect(stats[1]).toMatchObject({ orders: 1, late: 1, fillRate: 0 });
  });
  it("lastReceiptDays keeps the latest day", () => {
    const days = lastReceiptDays(
      [{ id: "o", receipts: [{ at: "2026-12-02" }, { at: "2026-12-04" }, { at: "2026-12-03" }] }],
      (at) => at,
    );
    expect(days.get("o")).toBe("2026-12-04");
  });
});

describe("schemas", () => {
  it("request needs lines", () => {
    expect(purchaseRequestSchema.safeParse({ lines: [] }).success).toBe(false);
  });
  it("order needs a supplier", () => {
    const r = purchaseOrderSchema.safeParse({
      supplierName: "",
      expectedOn: null,
      lines: [{ materialId: sack.id, unitId: null, qty: 1 }],
    });
    expect(r.success).toBe(false);
  });
});
