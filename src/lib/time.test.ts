import { describe, expect, it } from "vitest";
import {
  formatDateTime,
  businessDate,
  countDay,
  formatClock,
  formatLastSeen,
  formatLongDate,
  greetingFor,
  isLastDayOfMonth,
  requestDay,
} from "./time";

describe("countDay", () => {
  it("keeps counts after midnight on the day before, until 5 in the morning", () => {
    expect(countDay(new Date("2026-11-05T00:40:00+03:00"))).toBe("2026-11-04");
    expect(countDay(new Date("2026-11-05T04:59:00+03:00"))).toBe("2026-11-04");
    expect(countDay(new Date("2026-11-05T05:00:00+03:00"))).toBe("2026-11-05");
    expect(countDay(new Date("2026-11-04T23:00:00+03:00"))).toBe("2026-11-04");
  });
});

describe("requestDay", () => {
  it("keeps night orders on the day before, until 10 in the morning", () => {
    expect(requestDay(new Date("2026-12-07T06:10:00+03:00"))).toBe("2026-12-06");
    expect(requestDay(new Date("2026-12-07T09:59:00+03:00"))).toBe("2026-12-06");
    expect(requestDay(new Date("2026-12-07T10:00:00+03:00"))).toBe("2026-12-07");
    expect(requestDay(new Date("2026-12-06T23:42:00+03:00"))).toBe("2026-12-06");
  });
});

describe("isLastDayOfMonth", () => {
  it("knows month ends, February included", () => {
    expect(isLastDayOfMonth("2026-11-30")).toBe(true);
    expect(isLastDayOfMonth("2026-11-29")).toBe(false);
    expect(isLastDayOfMonth("2026-12-31")).toBe(true);
    expect(isLastDayOfMonth("2027-02-28")).toBe(true);
    expect(isLastDayOfMonth("2028-02-28")).toBe(false);
  });
});

describe("businessDate", () => {
  it("uses Amman time, not UTC", () => {
    expect(businessDate(new Date("2026-10-22T21:30:00Z"))).toBe("2026-10-23");
  });

  it("stays on the same day just before Amman midnight", () => {
    expect(businessDate(new Date("2026-10-22T20:59:00Z"))).toBe("2026-10-22");
  });
});

describe("formatClock", () => {
  it("formats Amman time without a leading zero", () => {
    expect(formatClock(new Date("2026-10-23T06:21:00Z"))).toBe("9:21");
  });

  it("uses 24-hour time in the evening", () => {
    expect(formatClock(new Date("2026-10-23T18:00:00Z"))).toBe("21:00");
  });

  it("shows midnight as 0:00", () => {
    expect(formatClock(new Date("2026-10-22T21:00:00Z"))).toBe("0:00");
  });
});

describe("greetingFor", () => {
  it("says good morning before noon in Amman", () => {
    expect(greetingFor(new Date("2026-10-23T08:59:00Z"))).toBe("صباح الخير");
  });

  it("says good evening from noon in Amman", () => {
    expect(greetingFor(new Date("2026-10-23T09:00:00Z"))).toBe("مسا الخير");
  });
});

describe("formatLastSeen", () => {
  const now = new Date("2026-10-23T09:30:00Z"); // 12:30 بعمّان

  it("shows today with the time", () => {
    expect(formatLastSeen(new Date("2026-10-23T06:12:00Z"), now)).toBe("اليوم 9:12");
  });

  it("shows yesterday with the time", () => {
    expect(formatLastSeen(new Date("2026-10-22T18:40:00Z"), now)).toBe("أمس 21:40");
  });

  it("counts days for anything older", () => {
    expect(formatLastSeen(new Date("2026-10-20T06:00:00Z"), now)).toBe("قبل 3 أيام");
    expect(formatLastSeen(new Date("2026-10-11T06:00:00Z"), now)).toBe("قبل 12 يوم");
  });

  it("says never for someone who has not signed in", () => {
    expect(formatLastSeen(null, now)).toBe("ما دخل لسا");
  });
});

describe("formatLongDate", () => {
  it("formats weekday, day and month like the design", () => {
    expect(formatLongDate("2026-10-23")).toBe("الجمعة 23 أكتوبر");
  });

  it("handles single-digit days", () => {
    expect(formatLongDate("2026-11-01")).toBe("الأحد 1 نوفمبر");
  });
});

describe("formatDateTime", () => {
  it("writes the day, the date and the clock", () => {
    expect(formatDateTime(new Date("2026-11-23T21:56:00Z"))).toBe("الثلاثاء 24 نوفمبر · 0:56");
  });
});

describe("countDayStart", () => {
  it("is 5am Amman (02:00 UTC) and agrees with countDay", async () => {
    const { countDayStart, countDay } = await import("./time");
    const start = countDayStart("2026-12-15");
    expect(start.toISOString()).toBe("2026-12-15T02:00:00.000Z");
    expect(countDay(start)).toBe("2026-12-15");
    expect(countDay(new Date(start.getTime() - 1))).toBe("2026-12-14");
  });
});
