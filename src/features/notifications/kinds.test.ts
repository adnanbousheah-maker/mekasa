import { describe, expect, it } from "vitest";
import { kindLabel } from "./kinds";

describe("kindLabel", () => {
  it("names known kinds", () => {
    expect(kindLabel("count")).toBe("الجرد");
    expect(kindLabel("account_locked")).toBe("حسابات مقفولة");
  });
  it("falls back for unknown kinds", () => {
    expect(kindLabel("whatever")).toBe("تنبيهات");
  });
});
