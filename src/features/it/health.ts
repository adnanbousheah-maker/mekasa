import { z } from "zod";

/** حدود Supabase المجاني (اللي صاحب المشروع ما رح يترك). */
export const FREE_DB_BYTES = 500 * 1024 * 1024;
export const FREE_STORAGE_BYTES = 1024 * 1024 * 1024;
/** من هون وفوق برتقالي، ومن 85% أحمر. */
const WARN_RATIO = 0.6;
const DANGER_RATIO = 0.85;

const num = z.coerce.number();
export const healthSchema = z.object({
  checked_at: z.string(),
  db_bytes: num,
  tables: z.array(z.object({ name: z.string(), bytes: num })),
  storage: z.array(z.object({ bucket: z.string(), files: num, bytes: num })),
  heartbeat: z.object({ last_ok_at: z.string(), last_gap_seconds: num.nullable() }).nullable(),
  jobs: z.array(
    z.object({
      name: z.string(),
      schedule: z.string(),
      active: z.boolean(),
      last_run_at: z.string().nullable(),
      last_status: z.string().nullable(),
      last_message: z.string().nullable(),
      failed_24h: num,
    }),
  ),
  http_last_hour: z.object({ ok: num, failed: num, last_error: z.string().nullable() }),
  logins_24h: z.object({ ok: num, failed: num }),
});
export type Health = z.infer<typeof healthSchema>;

export type Tone = "ok" | "warn" | "danger";

export function usageTone(bytes: number, limit: number): Tone {
  const ratio = bytes / limit;
  return ratio >= DANGER_RATIO ? "danger" : ratio >= WARN_RATIO ? "warn" : "ok";
}

/** "12.4 ميغا"، "1.2 غيغا". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} كيلوبايت`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} ميغا`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} غيغا`;
}

export function percent(bytes: number, limit: number): number {
  return Math.round((bytes / limit) * 100);
}

/** اسم مفهوم لكل مهمة مجدولة. */
export const JOB_LABELS: Record<string, string> = {
  "mekasa-reminders": "التذكيرات والتنبيهات (كل دقيقة)",
  "mekasa-login-attempts-cleanup": "مسح محاولات الدخول القديمة",
  "mekasa-close-partial-requests": "تسكير الطلبات الجزئية (موقوفة)",
  "mekasa-cron-history-cleanup": "مسح سجل المهام القديم",
  "mekasa-notifications-cleanup": "مسح الإشعارات القديمة",
};

/** حالة مهمة: موقوفة، آخر مرة فشلت، أو تمام. */
export function jobTone(job: Health["jobs"][number]): Tone {
  if (!job.active) return "ok";
  if (job.last_status === "failed") return "danger";
  if (job.failed_24h > 0) return "warn";
  return "ok";
}
