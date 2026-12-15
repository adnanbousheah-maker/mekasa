import { describe, expect, it } from "vitest";
import { FREE_DB_BYTES, formatBytes, healthSchema, jobTone, percent, usageTone } from "./health";

describe("usageTone", () => {
  it("ok under 60%", () => expect(usageTone(FREE_DB_BYTES * 0.3, FREE_DB_BYTES)).toBe("ok"));
  it("warn from 60%", () => expect(usageTone(FREE_DB_BYTES * 0.6, FREE_DB_BYTES)).toBe("warn"));
  it("danger from 85%", () => expect(usageTone(FREE_DB_BYTES * 0.9, FREE_DB_BYTES)).toBe("danger"));
});

describe("formatBytes", () => {
  it("formats sizes", () => {
    expect(formatBytes(2048)).toBe("2 كيلوبايت");
    expect(formatBytes(29 * 1024 * 1024)).toBe("29.0 ميغا");
    expect(formatBytes(2 * 1024 * 1024 * 1024)).toBe("2.00 غيغا");
  });
  it("percent", () => expect(percent(FREE_DB_BYTES / 4, FREE_DB_BYTES)).toBe(25));
});

describe("jobTone", () => {
  const job = { name: "x", schedule: "*", active: true, last_run_at: null, last_status: "succeeded", last_message: null, failed_24h: 0 };
  it("ok", () => expect(jobTone(job)).toBe("ok"));
  it("failed last run", () => expect(jobTone({ ...job, last_status: "failed" })).toBe("danger"));
  it("failures today", () => expect(jobTone({ ...job, failed_24h: 2 })).toBe("warn"));
  it("inactive is fine", () => expect(jobTone({ ...job, active: false, last_status: "failed" })).toBe("ok"));
});

describe("healthSchema", () => {
  it("parses the RPC shape (bigints as strings)", () => {
    const parsed = healthSchema.parse({
      checked_at: "2026-12-15T10:00:00Z",
      db_bytes: "30000000",
      tables: [{ name: "stock_movements", bytes: 1000 }],
      storage: [{ bucket: "waste-photos", files: 3, bytes: "5000" }],
      heartbeat: null,
      jobs: [],
      http_last_hour: { ok: 60, failed: 0, last_error: null },
      logins_24h: { ok: 4, failed: 1 },
    });
    expect(parsed.db_bytes).toBe(30000000);
    expect(parsed.storage[0].bytes).toBe(5000);
  });
});
