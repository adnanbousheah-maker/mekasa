import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { clearAllDrafts, readDraft, useCountDraft, writeDraft } from "./draft";

const START = "2026-12-15T06:00:00.000Z";

describe("useCountDraft", () => {
  afterEach(() => {
    clearAllDrafts();
    vi.restoreAllMocks();
  });

  it("does not save the empty form, then saves what the staff types", () => {
    const restore = vi.fn();
    const startedAt = new Date().toISOString();
    const { result, rerender } = renderHook(({ v }) => useCountDraft("h", v, restore, startedAt), {
      initialProps: { v: { a: 0 } },
    });
    expect(readDraft("h")).toBeNull();
    expect(result.current.restored).toBe(false);
    expect(result.current.startedAt).toBe(startedAt);
    rerender({ v: { a: 4 } });
    expect(readDraft("h")).toMatchObject({ value: { a: 4 }, startedAt });
    expect(restore).not.toHaveBeenCalled();
    act(() => result.current.clear());
    expect(readDraft("h")).toBeNull();
  });

  it("restores a saved draft with its own start time, and discard starts over", () => {
    const savedStart = new Date(Date.now() - 60_000).toISOString();
    writeDraft("h", { a: 7 }, savedStart);
    const restore = vi.fn();
    const { result, rerender } = renderHook(({ v }) => useCountDraft("h", v, restore, START), {
      initialProps: { v: { a: 0 } },
    });
    expect(restore).toHaveBeenCalledWith({ a: 7 });
    expect(result.current.restored).toBe(true);
    expect(result.current.startedAt).toBe(savedStart);

    act(() => result.current.discard());
    expect(readDraft("h")).toBeNull();
    expect(result.current.restored).toBe(false);
    // الفورم الفاضي بعد "ابدأ من جديد" ما بينحفظ
    rerender({ v: { a: 0 } });
    expect(readDraft("h")).toBeNull();
  });

  it("does nothing when disabled", () => {
    writeDraft("h", { a: 7 }, new Date().toISOString());
    const restore = vi.fn();
    const { rerender } = renderHook(({ v }) => useCountDraft("h", v, restore, START, false), {
      initialProps: { v: { a: 0 } },
    });
    rerender({ v: { a: 2 } });
    expect(restore).not.toHaveBeenCalled();
    expect(readDraft<{ a: number }>("h")?.value).toEqual({ a: 7 });
  });
});

describe("draft storage when the browser blocks it", () => {
  afterEach(() => vi.restoreAllMocks());

  it("never throws", () => {
    for (const m of ["getItem", "setItem", "removeItem"] as const) {
      vi.spyOn(Storage.prototype, m).mockImplementation(() => {
        throw new Error("blocked");
      });
    }
    expect(readDraft("x")).toBeNull();
    expect(() => writeDraft("x", 1, START)).not.toThrow();
    expect(() => clearAllDrafts()).not.toThrow();
  });

  it("drops a draft without a start time", () => {
    window.localStorage.setItem("mekasa:count-draft:bad", JSON.stringify({ value: 1 }));
    expect(readDraft("bad")).toBeNull();
    expect(window.localStorage.getItem("mekasa:count-draft:bad")).toBeNull();
  });
});
