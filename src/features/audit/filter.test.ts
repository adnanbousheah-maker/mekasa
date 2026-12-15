import { describe, expect, it } from "vitest";
import { auditFilterFrom } from "./filter";

const id = "11111111-1111-4111-8111-111111111111";

describe("auditFilterFrom", () => {
  it("keeps valid filters from a plain object", () => {
    expect(
      auditFilterFrom({ type: "products", who: id, from: "2026-12-01", to: "2026-12-15", page: "2" }),
    ).toEqual({
      table: "products",
      staffId: id,
      from: "2026-12-01",
      to: "2026-12-15",
      page: 2,
    });
  });

  it("reads URLSearchParams too", () => {
    const f = auditFilterFrom(new URLSearchParams("type=staff&page=3"));
    expect(f.table).toBe("staff");
    expect(f.page).toBe(3);
  });

  it("drops anything invalid", () => {
    expect(
      auditFilterFrom({ type: "secrets", who: "x", from: "1/12/2026", to: ["2026-12-01"], page: "-1" }),
    ).toEqual({ table: undefined, staffId: undefined, from: undefined, to: undefined, page: 0 });
    expect(auditFilterFrom({ page: "1.5" }).page).toBe(0);
    expect(auditFilterFrom({}).page).toBe(0);
  });
});
