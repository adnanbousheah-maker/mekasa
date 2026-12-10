import { describe, expect, it } from "vitest";
import {
  applyReceiptFilters,
  groupDeliveries,
  lineAmount,
  parseReceiptFilters,
  summarizeByMaterial,
  summarizeByStaff,
  type ReceiptLineInput,
} from "./receipts-report";

const line = (over: Partial<ReceiptLineInput>): ReceiptLineInput => ({
  id: 1,
  at: "2026-12-09T08:00:00Z",
  day: "2026-12-09",
  materialId: "sugar",
  materialName: "سكر",
  baseUnit: "كيلو",
  qtyBase: 50,
  enteredQty: 1,
  unitName: "شوال",
  supplierName: null,
  invoicePath: null,
  byId: "omar",
  by: "عمر",
  ...over,
});

const lines = [
  line({
    id: 5,
    at: "2026-12-09T10:00:00Z",
    invoicePath: "loc/inv.jpg",
    materialId: "egg",
    materialName: "بيض",
    qtyBase: 360,
    enteredQty: 12,
    unitName: "كرتونة",
  }),
  line({ id: 4, at: "2026-12-09T10:00:00Z", invoicePath: "loc/inv.jpg" }),
  line({ id: 3, at: "2026-12-08T07:00:00Z", day: "2026-12-08", supplierName: "المورد أ" }),
  line({
    id: 2,
    at: "2026-12-08T06:00:00Z",
    day: "2026-12-08",
    byId: "sami",
    by: "سامي",
    enteredQty: null,
    unitName: null,
    qtyBase: 25,
  }),
];

describe("receipts report", () => {
  it("groups lines of one receipt and keeps newest first", () => {
    const d = groupDeliveries(lines);
    expect(d).toHaveLength(3);
    expect(d[0].lines.map((l) => l.id)).toEqual([5, 4]);
    expect(d[0].invoiceMovementId).toBe(5);
    expect(d[1].invoiceMovementId).toBeNull();
  });

  it("filters by staff, invoice and supplier", () => {
    const d = groupDeliveries(lines);
    expect(applyReceiptFilters(d, parseReceiptFilters({ inv: "without" }))).toHaveLength(2);
    expect(applyReceiptFilters(d, parseReceiptFilters({ inv: "with" }))).toHaveLength(1);
    expect(applyReceiptFilters(d, parseReceiptFilters({ by: "sami" }))).toHaveLength(1);
    expect(applyReceiptFilters(d, parseReceiptFilters({ sup: "المورد أ" }))).toHaveLength(1);
    expect(applyReceiptFilters(d, parseReceiptFilters({ sup: "-" }))).toHaveLength(2);
    expect(parseReceiptFilters({ inv: "weird" }).invoice).toBe("all");
  });

  it("summarizes by staff and material", () => {
    const d = groupDeliveries(lines);
    const s = summarizeByStaff(d);
    expect(s[0]).toMatchObject({ by: "عمر", deliveries: 2, withInvoice: 1, withoutInvoice: 1, lines: 3 });
    const m = summarizeByMaterial(d);
    const sugar = m.find((x) => x.materialId === "sugar")!;
    expect(sugar).toMatchObject({ qtyBase: 125, times: 3, packs: null });
    expect(m.find((x) => x.materialId === "egg")!.packs).toEqual({ unitName: "كرتونة", count: 12 });
  });

  it("formats amounts", () => {
    expect(lineAmount(lines[0])).toBe("12 كرتونة (360 كيلو)");
    expect(lineAmount(lines[3])).toBe("25 كيلو");
  });
});
