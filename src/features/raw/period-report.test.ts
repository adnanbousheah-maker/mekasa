import { describe, expect, it } from "vitest";
import {
  bucketKeys,
  bucketOf,
  consumptionBuckets,
  defaultBucketBy,
  summarizeRawPeriod,
  weekStartOf,
  type RawLedgerMove,
} from "./period-report";

const m = (day: string, kind: RawLedgerMove["kind"], qtyBase: number, toBranch = false): RawLedgerMove => ({
  materialId: "a",
  day,
  kind,
  qtyBase,
  toBranch,
});

describe("summarizeRawPeriod", () => {
  it("opening + received − closing = consumed + to branches", () => {
    const r = summarizeRawPeriod(
      [
        m("2026-11-23", "opening_balance", 100),
        m("2026-11-28", "count_adjustment", -10),
        m("2026-12-02", "receipt", 50),
        m("2026-12-03", "count_adjustment", -30),
        m("2026-12-04", "issue", -5, true),
        m("2026-12-05", "count_adjustment", 2),
        m("2026-12-09", "receipt", 999),
      ],
      "2026-12-01",
      "2026-12-07",
    ).get("a")!;
    expect(r).toMatchObject({ opening: 90, received: 50, toBranches: 5, consumed: 28, closing: 107 });
  });

  it("a first count inside the period is opening stock, not consumption", () => {
    const r = summarizeRawPeriod(
      [m("2026-12-02", "opening_balance", 40), m("2026-12-03", "count_adjustment", -4.5)],
      "2026-12-01",
      "2026-12-07",
    ).get("a")!;
    expect(r).toMatchObject({ opening: 40, consumed: 4.5, closing: 35.5 });
  });

  it("old production issues and admin corrections count as consumption", () => {
    const r = summarizeRawPeriod(
      [m("2026-12-02", "issue", -3), m("2026-12-03", "admin_correction", 1)],
      "2026-12-01",
      "2026-12-07",
    ).get("a")!;
    expect(r.consumed).toBe(2);
    expect(r.toBranches).toBe(0);
  });
});

describe("consumption buckets", () => {
  it("week starts Saturday", () => {
    // 2026-12-10 الخميس، السبت قبله 5 ديسمبر
    expect(weekStartOf("2026-12-10")).toBe("2026-12-05");
    expect(weekStartOf("2026-12-05")).toBe("2026-12-05");
    expect(weekStartOf("2026-12-04")).toBe("2026-11-28");
    expect(bucketOf("2026-12-10", "month")).toBe("2026-12");
  });

  it("lists buckets across the period", () => {
    expect(bucketKeys("2026-12-01", "2026-12-03", "day")).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(bucketKeys("2026-12-01", "2026-12-10", "week")).toEqual(["2026-11-28", "2026-12-05"]);
    expect(bucketKeys("2026-11-20", "2026-12-10", "month")).toEqual(["2026-11", "2026-12"]);
    expect(defaultBucketBy(1)).toBe("day");
    expect(defaultBucketBy(30)).toBe("week");
    expect(defaultBucketBy(120)).toBe("month");
  });

  it("counts count shortfalls, corrections and old issues, not receipts or branch issues", () => {
    const b = consumptionBuckets(
      [
        m("2026-12-01", "opening_balance", 100),
        m("2026-12-01", "count_adjustment", -10),
        m("2026-12-02", "receipt", 50),
        m("2026-12-02", "issue", -4, true),
        m("2026-12-02", "issue", -3),
        m("2026-12-02", "admin_correction", -1.5),
        m("2026-12-03", "count_adjustment", 2),
        m("2026-11-30", "count_adjustment", -99),
      ],
      "2026-12-01",
      "2026-12-03",
      "day",
    ).get("a")!;
    expect(b.get("2026-12-01")).toBe(10);
    expect(b.get("2026-12-02")).toBe(4.5);
    expect(b.get("2026-12-03")).toBe(-2);
    expect(b.has("2026-11-30")).toBe(false);
  });
});
