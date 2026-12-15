import { describe, expect, it } from "vitest";
import { isBigMiss } from "./missing";

describe("isBigMiss", () => {
  const cake = { sell_mode: "whole_and_pieces", effective_pieces_per_cake: 10 };
  const piece = { sell_mode: "pieces_only", effective_pieces_per_cake: null };

  it("counts cakes by the product's own size", () => {
    expect(isBigMiss(29, cake)).toBe(false);
    expect(isBigMiss(30, cake)).toBe(true);
    expect(isBigMiss(18, { ...cake, effective_pieces_per_cake: 6 })).toBe(true);
  });

  it("counts pieces-only products by the unit", () => {
    expect(isBigMiss(4, piece)).toBe(false);
    expect(isBigMiss(5, piece)).toBe(true);
  });
});
