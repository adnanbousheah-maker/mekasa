import { afterEach, describe, expect, it, vi } from "vitest";
import { readRecent, rememberPage } from "./recent";

const KEY = "mekasa:recent-pages";

describe("recent pages", () => {
  afterEach(() => {
    window.localStorage.removeItem(KEY);
    vi.restoreAllMocks();
  });

  it("is empty at first", () => {
    expect(readRecent()).toEqual([]);
  });

  it("puts the newest first without duplicates, six at most", () => {
    for (let i = 0; i < 8; i++) rememberPage({ href: `/p${i}`, label: `${i}` });
    rememberPage({ href: "/p5", label: "5" });
    const list = readRecent();
    expect(list).toHaveLength(6);
    expect(list[0].href).toBe("/p5");
    expect(list.filter((p) => p.href === "/p5")).toHaveLength(1);
  });

  it("ignores broken or unexpected storage", () => {
    window.localStorage.setItem(KEY, "{not json");
    expect(readRecent()).toEqual([]);
    window.localStorage.setItem(KEY, '{"a":1}');
    expect(readRecent()).toEqual([]);
  });

  it("does not throw when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => rememberPage({ href: "/x", label: "x" })).not.toThrow();
  });
});
