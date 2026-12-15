import { describe, expect, it } from "vitest";
import { countReminderMessage, monthlyCountMessage, subscriptionSchema } from "./subscription";

const keys = { p256dh: "BNc", auth: "xyz" };

describe("subscriptionSchema", () => {
  it("accepts the known push services", () => {
    for (const endpoint of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://db5p.notify.windows.com/w/?token=abc",
      "https://web.push.apple.com/abc",
    ]) {
      expect(subscriptionSchema.safeParse({ endpoint, keys }).success).toBe(true);
    }
  });

  it("rejects anything else (no internal addresses)", () => {
    for (const endpoint of [
      "http://fcm.googleapis.com/x",
      "https://169.254.169.254/latest",
      "https://evil.com/fcm.googleapis.com/",
    ]) {
      expect(subscriptionSchema.safeParse({ endpoint, keys }).success).toBe(false);
    }
  });
});

describe("countReminderMessage", () => {
  it("writes the reminder and the late warning", () => {
    expect(countReminderMessage("count_reminder", "9:00", "فرع الصويفية")).toEqual({
      title: "جرد الساعة 9:00",
      body: "وقت جرد فرع الصويفية قرّب. افتح التطبيق وابدأ.",
      url: "/count",
      tag: "count-9:00-فرع الصويفية",
    });
    expect(countReminderMessage("count_late", "9:00", "المصنع").title).toBe("جرد الساعة 9:00 متأخر");
  });
});

describe("monthlyCountMessage", () => {
  it("monthly cake count: reminder and late", () => {
    const m = monthlyCountMessage(false, "stock", "20:00", "الصويفية", "branch", "l1");
    expect(m).toEqual({
      title: "اليوم جرد آخر الشهر",
      body: "الصويفية: الساعة 20:00 عدّ كل الكيك.",
      url: "/count",
      tag: "monthly-stock-l1",
    });
    expect(monthlyCountMessage(true, "stock", "20:00", "الصويفية", "branch", "l1").title).toBe(
      "جرد آخر الشهر متأخر",
    );
  });

  it("packaging and raw go to their own count screens", () => {
    const p = monthlyCountMessage(false, "stock", "9:00", "المستودع", "packaging", "l2");
    expect(p.url).toBe("/packaging/count");
    expect(p.body).toContain("مواد التغليف");
    const r = monthlyCountMessage(true, "raw", "9:00", "المصنع", "factory", "l3");
    expect(r.url).toBe("/factory/raw/count");
    expect(r.body).toContain("المواد الأولية");
  });

  it("daily raw count has its own wording and tag", () => {
    const on = monthlyCountMessage(false, "raw", "13:00", "المصنع", "factory", "l3", true);
    expect(on).toMatchObject({ title: "جرد المواد اليومي", tag: "daily-raw-l3" });
    const late = monthlyCountMessage(true, "raw", "13:00", "المصنع", "factory", "l3", true);
    expect(late.title).toBe("جرد المواد اليومي متأخر");
  });
});
