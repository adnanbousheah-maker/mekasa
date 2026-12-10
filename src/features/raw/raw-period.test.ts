import { describe, expect, it } from "vitest";
import { bucketLabel, resolveRawPeriod } from "./raw-period";

describe("resolveRawPeriod", () => {
  it("today and yesterday are single count days", () => {
    expect(resolveRawPeriod("2026-12-10", "today")).toEqual({
      preset: "today",
      from: "2026-12-10",
      to: "2026-12-10",
      days: 1,
    });
    expect(resolveRawPeriod("2026-12-10", "yesterday").from).toBe("2026-12-09");
  });

  it("falls back to this month", () => {
    const p = resolveRawPeriod("2026-12-10", "nonsense");
    expect(p.preset).toBe("month");
    expect(p.from).toBe("2026-12-01");
    expect(p.to).toBe("2026-12-10");
  });

  it("custom range", () => {
    const p = resolveRawPeriod("2026-12-10", "custom", "2026-12-02", "2026-12-04");
    expect(p).toMatchObject({ preset: "custom", from: "2026-12-02", to: "2026-12-04", days: 3 });
  });
});

describe("bucketLabel", () => {
  it("labels days, clipped weeks and months", () => {
    expect(bucketLabel("2026-12-10", "day", "2026-12-01", "2026-12-10")).toMatch(/ 10\/12$/);
    expect(bucketLabel("2026-11-28", "week", "2026-12-01", "2026-12-10")).toBe("1/12 – 4/12");
    expect(bucketLabel("2026-12-05", "week", "2026-12-01", "2026-12-10")).toBe("5/12 – 10/12");
    expect(bucketLabel("2026-12", "month", "2026-11-01", "2026-12-10")).toBe("ديسمبر 2026");
  });
});
