import { describe, expect, it } from "vitest";
import { orderSheets } from "./sheets";

const d = (id: string, to: string, name: string, at: string) => ({
  id,
  toLocationId: to,
  toName: name,
  dispatchedAt: at,
});

describe("orderSheets", () => {
  it("orders by branch then time and numbers the trips of a branch", () => {
    const sheets = orderSheets([
      d("j1", "J", "الجبيهة", "2026-12-03T08:00:00Z"),
      d("s2", "S", "الصويفية", "2026-12-03T10:00:00Z"),
      d("d1", "D", "دابوق", "2026-12-03T07:00:00Z"),
      d("s1", "S", "الصويفية", "2026-12-03T07:30:00Z"),
    ]);
    expect(sheets.map((s) => [s.dispatch.id, s.trip])).toEqual([
      ["s1", 1],
      ["s2", 2],
      ["d1", undefined],
      ["j1", undefined],
    ]);
  });
});
