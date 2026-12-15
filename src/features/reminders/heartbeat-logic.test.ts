import { describe, expect, it } from "vitest";
import { durationPhrase, staleMinutes } from "./heartbeat-logic";

describe("staleMinutes", () => {
  const now = new Date("2026-12-15T10:00:00Z");
  it("null without a heartbeat", () => expect(staleMinutes(null, now)).toBeNull());
  it("null when fresh", () => expect(staleMinutes("2026-12-15T09:55:00Z", now)).toBeNull());
  it("minutes when stale", () => expect(staleMinutes("2026-12-15T09:45:00Z", now)).toBe(15));
});

describe("durationPhrase", () => {
  it("formats", () => {
    expect(durationPhrase(45)).toBe("45 دقيقة");
    expect(durationPhrase(120)).toBe("ساعتين");
    expect(durationPhrase(65)).toBe("ساعة و5 دقايق");
    expect(durationPhrase(0)).toBe("أقل من دقيقة");
  });
});
