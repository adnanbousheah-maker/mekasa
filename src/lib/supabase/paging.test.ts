import { describe, expect, it } from "vitest";
import { fetchAll } from "./paging";

describe("fetchAll", () => {
  it("keeps asking until a short page", async () => {
    const rows = Array.from({ length: 25 }, (_, i) => i);
    const calls: [number, number][] = [];
    const all = await fetchAll(
      async (from, to) => {
        calls.push([from, to]);
        return { data: rows.slice(from, to + 1), error: null };
      },
      "numbers",
      10,
    );
    expect(all).toEqual(rows);
    expect(calls).toEqual([
      [0, 9],
      [10, 19],
      [20, 29],
    ]);
  });

  it("throws on an error", async () => {
    await expect(fetchAll(async () => ({ data: null, error: { message: "boom" } }), "x")).rejects.toThrow(
      "Could not load x: boom",
    );
  });
});
