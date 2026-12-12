import { describe, expect, it } from "vitest";
import {
  enteredAmount,
  isShortage,
  isWaitingTooLong,
  lineTotal,
  money,
  purchaseSchema,
  purchaseTotal,
  remainingEntry,
  suggestOrder,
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

describe("isWaitingTooLong / isShortage", () => {
  it("waiting too long after 2 days when not all received", () => {
    expect(isWaitingTooLong({ status: "sent", boughtOn: "2026-12-09" }, "2026-12-11")).toBe(true);
    expect(isWaitingTooLong({ status: "partly_received", boughtOn: "2026-12-10" }, "2026-12-11")).toBe(false);
    expect(isWaitingTooLong({ status: "received", boughtOn: "2026-12-01" }, "2026-12-11")).toBe(false);
    expect(isWaitingTooLong({ status: "sent", boughtOn: null }, "2026-12-11")).toBe(false);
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
  it("money and totals", () => {
    expect(money(12.5)).toBe("12.500 د.أ");
    expect(lineTotal({ enteredQty: 3, unitPrice: 31.5 })).toBe(94.5);
    expect(lineTotal({ enteredQty: 3, unitPrice: null })).toBeNull();
    expect(
      purchaseTotal([
        { enteredQty: 2, unitPrice: 0.1 },
        { enteredQty: 1, unitPrice: 0.2 },
        { enteredQty: 5, unitPrice: null },
      ]),
    ).toBe(0.4);
  });
});

describe("purchaseSchema", () => {
  const line = { materialId: "6f1c2f9e-1d2b-4a3c-9e8f-0a1b2c3d4e5f", unitId: null, qty: 2, unitPrice: 3 };
  it("needs a date, lines and a price", () => {
    expect(purchaseSchema.safeParse({ boughtOn: "2026-12-11", lines: [line] }).success).toBe(true);
    expect(purchaseSchema.safeParse({ boughtOn: "", lines: [line] }).success).toBe(false);
    expect(purchaseSchema.safeParse({ boughtOn: "2026-12-11", lines: [] }).success).toBe(false);
    expect(
      purchaseSchema.safeParse({ boughtOn: "2026-12-11", lines: [{ ...line, unitPrice: 0 }] }).success,
    ).toBe(false);
  });
  it("rejects the same material twice", () => {
    expect(purchaseSchema.safeParse({ boughtOn: "2026-12-11", lines: [line, line] }).success).toBe(false);
  });
});
