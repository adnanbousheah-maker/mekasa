import { describe, expect, it } from "vitest";
import { buildPlan, planDay, planShortages, type PlanRequest } from "./plan";

// 27 ديسمبر 2026 بتوقيت عمّان (UTC+3)
const at = (time: string, day = "27") => new Date(`2026-12-${day}T${time}:00+03:00`).toISOString();
const DATE = "2026-12-27";

const night = (over: Partial<PlanRequest> = {}): PlanRequest => ({
  branchId: "swf",
  branchName: "الصويفية",
  requestedAt: at("23:30", "26"),
  open: true,
  lines: [{ productId: "latte", qtyPieces: 50 }],
  dispatches: [],
  ...over,
});
const out = (time: string, qtyPieces: number, productId = "latte") => ({
  id: time,
  at: at(time),
  lines: [{ productId, qtyPieces }],
});
const shortages = (requests: PlanRequest[], stock = 0) =>
  planShortages(
    DATE,
    requests,
    () => [{ productionDate: "2026-12-26", available: stock }],
    () => 10,
  );

describe("planDay", () => {
  it("puts evening and night orders on the next day, and daytime orders on the same day", () => {
    expect(planDay(new Date(at("19:59", "26")))).toBe("2026-12-26");
    expect(planDay(new Date(at("20:00", "26")))).toBe(DATE);
    expect(planDay(new Date(at("02:29")))).toBe(DATE);
    expect(planDay(new Date(at("14:35")))).toBe(DATE);
  });
});

describe("planShortages", () => {
  it("is what did not leave in the morning", () => {
    const { lines, expected } = shortages([night({ dispatches: [out("10:21", 20)] })]);
    expect(lines).toEqual([{ branchId: "swf", branchName: "الصويفية", productId: "latte", qtyPieces: 30 }]);
    expect(expected).toBe(false);
  });

  it("does not change when the rest leaves in the afternoon, even after the order is complete", () => {
    const dispatches = [out("10:21", 20), out("17:25", 30)];
    expect(shortages([night({ dispatches })]).lines[0].qtyPieces).toBe(30);
    expect(shortages([night({ dispatches, open: false })]).lines[0].qtyPieces).toBe(30);
  });

  it("counts two trucks close together as one morning trip", () => {
    const dispatches = [out("10:05", 20), out("10:40", 30)];
    expect(shortages([night({ dispatches })]).lines).toEqual([]);
  });

  it("drops what a closed order will never get, and never goes negative", () => {
    expect(shortages([night({ dispatches: [out("10:21", 20)], open: false })]).lines).toEqual([]);
    expect(shortages([night({ dispatches: [out("10:21", 70)] })]).lines).toEqual([]);
  });

  it("counts a daytime extra order in full, before and after it leaves", () => {
    const extra = night({ requestedAt: at("14:35") });
    expect(shortages([extra], 500).lines[0].qtyPieces).toBe(50);
    expect(shortages([{ ...extra, open: false, dispatches: [out("17:23", 50)] }]).lines[0].qtyPieces).toBe(
      50,
    );
  });

  it("before the morning trip, expects only what the stock cannot cover, shared between branches", () => {
    const both = [night(), night({ branchId: "dbq", branchName: "دابوق" })];
    const { lines, expected } = shortages(both, 60);
    expect(expected).toBe(true);
    expect(lines.map((l) => l.qtyPieces)).toEqual([20, 20]);
    expect(shortages(both, 100).lines).toEqual([]);
  });
});

describe("what is left after the orders leave", () => {
  const shiftOf = (requests: PlanRequest[], oldPieces: number, batches = [{ day: "26", qty: 0 }]) =>
    planShortages(
      DATE,
      requests,
      () => batches.map((b) => ({ productionDate: `2026-12-${b.day}`, available: b.qty })),
      () => 10,
      () => oldPieces,
    ).remainingShift.get("latte") ?? 0;

  it("gives back old cakes that left after the morning trip, up to the shortage they filled", () => {
    const dispatches = [out("10:21", 20), out("17:25", 30)];
    expect(shiftOf([night({ dispatches })], 30)).toBe(30);
    expect(shiftOf([night({ dispatches })], 0)).toBe(0);
    expect(shiftOf([night({ dispatches: [out("10:21", 20), out("17:25", 40)] })], 40)).toBe(30);
  });

  it("does not touch it for the morning trip", () => {
    expect(shiftOf([night({ dispatches: [out("10:21", 50)] })], 50)).toBe(0);
  });

  it("takes off what waiting orders will use, from old batches only", () => {
    expect(shiftOf([night()], 0, [{ day: "26", qty: 80 }])).toBe(-50);
    expect(
      shiftOf([night()], 0, [
        { day: "26", qty: 20 },
        { day: "27", qty: 80 },
      ]),
    ).toBe(-20);
  });
});

describe("buildPlan", () => {
  const latte = { id: "latte", nameEn: "Latte", piecesPerCake: 10 };
  const cup = { id: "cup", nameEn: "Cup", piecesPerCake: null };
  const none = { id: "none", nameEn: "None", piecesPerCake: 10 };
  const line = (productId: string, qtyPieces: number) => ({
    branchId: "swf",
    branchName: "الصويفية",
    productId,
    qtyPieces,
  });

  it("adds the minimum and the shortages, takes off what is left, in whole cakes, and skips items with neither", () => {
    const rows = buildPlan(
      [latte, cup, none],
      new Map([["latte", 50]]),
      [line("latte", 12), line("latte", 10), line("cup", 7)],
      new Map([["latte", 40]]),
      new Map([["cup", 3]]),
    );
    expect(rows).toEqual([
      { product: latte, min: 50, short: 22, remaining: 0, plan: 80, produced: 40 },
      { product: cup, min: 0, short: 7, remaining: 3, plan: 4, produced: 0 },
    ]);
  });

  it("never goes below zero, and keeps the item so everyone sees that it is enough", () => {
    const plan = (remaining: number) =>
      buildPlan([latte], new Map([["latte", 50]]), [], new Map(), new Map([["latte", remaining]]))[0];
    expect(plan(24)).toMatchObject({ remaining: 24, plan: 30 });
    expect(plan(90)).toMatchObject({ remaining: 90, plan: 0 });
    expect(plan(-5)).toMatchObject({ remaining: 0, plan: 50 });
  });
});
