import { describe, expect, it } from "vitest";
import { guardedRun, trackErrors } from "./guard";

/** client وهمي بيرجع نتيجة بعد سلسلة دوال، متل Supabase. */
function fakeDb(result: { data: unknown; error: { message: string } | null }) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    then: (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  return { from: () => builder };
}

describe("trackErrors", () => {
  it("records query errors", async () => {
    const errors: string[] = [];
    const db = trackErrors(fakeDb({ data: null, error: { message: "timeout" } }), errors);
    const { data } = (await db.from().select().eq()) as { data: unknown };
    expect(data).toBeNull();
    expect(errors).toEqual(["timeout"]);
  });

  it("works with Promise.all and records nothing on success", async () => {
    const errors: string[] = [];
    const db = trackErrors(fakeDb({ data: [1], error: null }), errors);
    const [a] = await Promise.all([db.from().select()]);
    expect(a).toEqual({ data: [1], error: null });
    expect(errors).toEqual([]);
  });
});

describe("guardedRun", () => {
  it("passes a clean result through", async () => {
    expect(await guardedRun([], async () => '{"rows":[]}')).toBe('{"rows":[]}');
  });

  it("adds a warning when a query failed", async () => {
    const errors: string[] = [];
    const out = JSON.parse(
      await guardedRun(errors, async () => {
        errors.push("boom");
        return '{"rows":[]}';
      }),
    );
    expect(out.warning).toContain("ما قدرت أجيب");
    expect(out.result).toEqual({ rows: [] });
  });

  it("turns a crash into an explicit error", async () => {
    const out = JSON.parse(
      await guardedRun([], async () => {
        throw new Error("x");
      }),
    );
    expect(out.error).toContain("ما قدرت أجيب");
  });
});
