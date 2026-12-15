import { describe, expect, it } from "vitest";
import { belowMinBody, groupBelowMin, type BelowMinRow } from "./below-min";

const row = (loc: string, product: string, name = product): BelowMinRow => ({
  location_id: loc,
  product_id: product,
  location: { name: `L${loc}`, kind: "branch" },
  product: { name_en: name },
});

describe("groupBelowMin", () => {
  it("groups by location and marks only unsent products as new", () => {
    const grouped = groupBelowMin([row("a", "1"), row("a", "2"), row("b", "3")], new Set(["a:1"]));
    expect(grouped.get("a")).toEqual({ name: "La", kind: "branch", products: ["1", "2"], newIds: ["2"] });
    expect(grouped.get("b")?.newIds).toEqual(["3"]);
  });

  it("skips rows without ids", () => {
    const grouped = groupBelowMin([{ ...row("a", "1"), product_id: null }], new Set());
    expect(grouped.size).toBe(0);
  });
});

describe("belowMinBody", () => {
  it("one product", () => {
    expect(belowMinBody("فرع X", ["Latte"])).toBe("فرع X: Latte قلّ عن الحد الأدنى.");
  });

  it("several products with count", () => {
    expect(belowMinBody("المصنع", ["A", "B"])).toBe("المصنع: 2 أصناف تحت الحد الأدنى: A، B.");
  });

  it("caps the list", () => {
    const names = Array.from({ length: 11 }, (_, i) => `P${i}`);
    expect(belowMinBody("X", names)).toContain("و3 كمان");
  });
});
