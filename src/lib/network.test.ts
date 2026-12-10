import { describe, expect, it } from "vitest";
import { guardNetwork, isNetworkError, NETWORK_ERROR_MESSAGE } from "./network";

describe("isNetworkError", () => {
  it("recognizes Safari and Chrome fetch failures", () => {
    expect(isNetworkError(new TypeError("Load failed"))).toBe(true);
    expect(isNetworkError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkError(new Error("ChunkLoadError: Loading chunk 5 failed"))).toBe(true);
  });
  it("leaves other errors alone", () => {
    expect(isNetworkError(new Error("destroy is not a function"))).toBe(false);
  });
});

describe("guardNetwork", () => {
  it("turns a network failure into a message", async () => {
    let shown = "";
    await guardNetwork(
      () => Promise.reject(new TypeError("Load failed")),
      (m) => (shown = m),
    );
    expect(shown).toBe(NETWORK_ERROR_MESSAGE);
  });
  it("rethrows anything else", async () => {
    await expect(
      guardNetwork(
        () => Promise.reject(new Error("boom")),
        () => {},
      ),
    ).rejects.toThrow("boom");
  });
});
