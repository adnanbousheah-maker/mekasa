import { describe, expect, it } from "vitest";
import { countErrorMessage } from "./errors";

describe("countErrorMessage", () => {
  it("explains each known refusal", () => {
    expect(countErrorMessage({ hint: "stale_count" })).toContain("في جرد ثاني انعمل هون");
    expect(countErrorMessage({ hint: "not_editable" })).toContain("عدّت ربع ساعة");
    expect(countErrorMessage({ code: "23505" })).toBe("هالجرد انعمل قبل. ارجع للرئيسية.");
    expect(countErrorMessage({ code: "42501" })).toBe("ما إلك صلاحية تجرد هون");
    expect(countErrorMessage({ message: "start time is out of range" })).toContain("أكثر من 12 ساعة");
    expect(countErrorMessage({ message: "production date must be within 60 days" })).toContain(
      "أقدم من شهرين",
    );
    expect(countErrorMessage({ message: "not a known product" })).toContain("انوقف");
    expect(countErrorMessage({ message: "product does not belong here" })).toContain("مش تبع هالجرد");
    expect(countErrorMessage({ message: "sauces have no batches" })).toContain("مش تبع هالجرد");
    expect(countErrorMessage({ code: "23514", message: "other check" })).toContain("صوّر الشاشة");
  });

  it("falls back to the network message", () => {
    expect(countErrorMessage({})).toBe("ما انحفظ الجرد. تأكد من النت وجرب كمان مرة.");
    expect(countErrorMessage({ code: "XX000", message: "boom" })).toContain("تأكد من النت");
  });
});
