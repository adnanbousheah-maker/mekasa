import { describe, expect, it } from "vitest";
import {
  amount,
  formatJod,
  stockValue,
  daysLeftLabel,
  groupMaterials,
  shortName,
  daysTone,
  newMaterialSchema,
  rawCountSchema,
  rawMoveSchema,
} from "./logic";

const id = "11111111-1111-4111-8111-111111111111";

describe("amount", () => {
  it("drops trailing zeros", () => {
    expect(amount(38, "كيلو")).toBe("38 كيلو");
    expect(amount(12.5, "لتر")).toBe("12.5 لتر");
    expect(amount(0.1 + 0.2, "كيلو")).toBe("0.3 كيلو");
  });
});

describe("days left", () => {
  it("speaks like the design and colours by urgency", () => {
    expect(daysLeftLabel(null)).toBeNull();
    expect(daysLeftLabel(0)).toBe("أقل من يوم");
    expect(daysLeftLabel(1)).toBe("يوم");
    expect(daysLeftLabel(2)).toBe("يومين");
    expect(daysLeftLabel(5)).toBe("5 أيام");
    expect(daysLeftLabel(30)).toBe("30 يوم");
    expect([daysTone(null), daysTone(2), daysTone(4), daysTone(9)]).toEqual([null, "danger", "warn", "ok"]);
  });
});

describe("schemas", () => {
  it("needs a positive quantity and a material", () => {
    expect(
      rawMoveSchema.safeParse({ materialId: id, kind: "receipt", qty: 0 }).error?.issues[0]?.message,
    ).toBe("الكمية لازم تكون أكثر من صفر");
    expect(rawMoveSchema.parse({ materialId: id, kind: "issue", qty: 2.5 }).unitId).toBeNull();
  });

  it("counts need at least one line", () => {
    expect(rawCountSchema.safeParse({ startedAt: "2026-10-23T06:00:00Z", lines: [] }).success).toBe(false);
  });

  it("a new material needs a name and a unit", () => {
    expect(newMaterialSchema.safeParse({ name: " ", baseUnit: "كيلو" }).error?.issues[0]?.message).toBe(
      "اكتب اسم المادة",
    );
    expect(newMaterialSchema.parse({ name: "طحين", baseUnit: "كيلو" })).toEqual({
      name: "طحين",
      baseUnit: "كيلو",
      minQty: 0,
      unitName: "",
      unitFactor: null,
    });
  });
});

describe("groupMaterials", () => {
  const m = (id: string, countGroup: string | null = null) => ({ id, countGroup });
  it("keeps the order and puts materials of the same group together, where the first one was", () => {
    const groups = groupMaterials([m("a"), m("big", "قواعد كيك"), m("b"), m("mid", "قواعد كيك")]);
    expect(groups.map((g) => g.map((x) => x.id))).toEqual([["a"], ["big", "mid"], ["b"]]);
  });
});

describe("shortName", () => {
  it("drops the group name inside the card", () => {
    expect(shortName("قواعد كيك كبير", "قواعد كيك")).toBe("كبير");
    expect(shortName("سكر", null)).toBe("سكر");
    expect(shortName("سكر", "قواعد كيك")).toBe("سكر");
  });
});

describe("stockValue", () => {
  it("is the stock times the price per base unit", () => {
    expect(stockValue(120, 0.49)).toBe(58.8);
  });
  it("is null without a price, and negative stock is worth nothing", () => {
    expect(stockValue(5, null)).toBeNull();
    expect(stockValue(5, undefined)).toBeNull();
    expect(stockValue(-3, 2)).toBe(0);
  });
});

describe("formatJod", () => {
  it("shows dinars with as many decimals as the size needs", () => {
    expect(formatJod(1250.4)).toBe("1,250 د");
    expect(formatJod(24.5)).toBe("24.5 د");
    expect(formatJod(0.015)).toBe("0.015 د");
  });
});
