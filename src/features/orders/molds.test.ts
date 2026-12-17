import { describe, expect, it } from "vitest";
import { isMold, moldPhrase, moldTotal } from "./molds";

const cake = { piecesPerCake: 10 };
describe("molds", () => {
  it("counts whole cakes of cake products only", () => {
    expect(isMold(cake)).toBe(true);
    expect(isMold({ piecesPerCake: null })).toBe(false);
    expect(isMold({ kind: "sauce", piecesPerCake: 10 })).toBe(false);
    expect(isMold({ piecesPerCake: 36, wholeUnit: "بوكس" })).toBe(false);
    expect(isMold({ piecesPerCake: 10, unit: "كاسة" })).toBe(false);
  });

  it("adds whole cakes and keeps the extra pieces apart", () => {
    expect(
      moldTotal([
        { qtyPieces: 25, product: cake },
        { qtyPieces: 12, product: { piecesPerCake: 6 } },
        { qtyPieces: 8, product: { piecesPerCake: null } },
        { qtyPieces: 0, product: cake },
      ]),
    ).toEqual({ cakes: 4, pieces: 5 });
  });

  it("says it in Arabic", () => {
    expect(moldPhrase({ cakes: 0, pieces: 0 })).toBe("0 قوالب");
    expect(moldPhrase({ cakes: 1, pieces: 0 })).toBe("قالب");
    expect(moldPhrase({ cakes: 2, pieces: 0 })).toBe("قالبين");
    expect(moldPhrase({ cakes: 5, pieces: 0 })).toBe("5 قوالب");
    expect(moldPhrase({ cakes: 24, pieces: 0 })).toBe("24 قالب");
    expect(moldPhrase({ cakes: 5, pieces: 4 })).toBe("5 قوالب + 4 قطع");
  });
});
