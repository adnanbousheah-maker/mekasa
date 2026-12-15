import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { PageHeader } from "@/features/admin/components/AdminBits";
import { requireAdmin } from "@/features/auth/session";
import {
  FREE_DB_BYTES,
  FREE_STORAGE_BYTES,
  JOB_LABELS,
  formatBytes,
  healthSchema,
  jobTone,
  percent,
  usageTone,
  type Tone,
} from "@/features/it/health";
import { durationPhrase, staleMinutes } from "@/features/reminders/heartbeat-logic";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/time";

// صحة النظام (IT والأدمن): المساحة، نبضة التذكيرات، المهام المجدولة، والدخول. قراءة بس.
export default function HealthPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Health />
    </Suspense>
  );
}

const card = "flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5";
const TONE_TEXT: Record<Tone, string> = { ok: "text-ok-text", warn: "text-warn-text", danger: "text-danger-text" };
const TONE_BAR: Record<Tone, string> = { ok: "bg-ok", warn: "bg-warn", danger: "bg-danger" };

async function Health() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_health");
  const parsed = healthSchema.safeParse(data);
  if (error || !parsed.success) {
    return (
      <>
        <PageHeader title="صحة النظام" />
        <p role="alert" className="rounded-xl bg-danger-soft p-4 text-danger-text">
          ما قدرت أجيب حالة النظام. جرّب كمان شوي.
        </p>
      </>
    );
  }
  const h = parsed.data;
  const now = new Date(h.checked_at);
  const storageBytes = h.storage.reduce((sum, s) => sum + s.bytes, 0);
  const stale = h.heartbeat ? staleMinutes(h.heartbeat.last_ok_at, now) : null;

  return (
    <>
      <PageHeader title="صحة النظام" subtitle={`آخر فحص ${formatDateTime(now)}`} />
      <div className="flex flex-col gap-4">
        <section aria-label="التذكيرات" className={card}>
          <h2 className="text-[17px] font-bold">التذكيرات والتنبيهات</h2>
          {!h.heartbeat ? (
            <p className="text-muted">لسا ما اشتغلت ولا مرة من وقت ما انضافت هالصفحة.</p>
          ) : stale !== null ? (
            <p className="font-semibold text-danger-text">
              واقفة من {durationPhrase(stale)}. آخر مرة اشتغلت {formatDateTime(new Date(h.heartbeat.last_ok_at))}.
            </p>
          ) : (
            <p className="font-semibold text-ok-text">
              شغّالة. آخر مرة {formatDateTime(new Date(h.heartbeat.last_ok_at))}.
            </p>
          )}
          <p className="text-sm text-muted">
            بآخر ساعة: {h.http_last_hour.ok} طلب نجح و{h.http_last_hour.failed} فشل
            {h.http_last_hour.last_error ? ` (آخر خطأ: ${h.http_last_hour.last_error})` : ""}.
          </p>
        </section>

        <section aria-label="المساحة" className={card}>
          <h2 className="text-[17px] font-bold">المساحة (الخطة المجانية)</h2>
          <Usage label="قاعدة البيانات" bytes={h.db_bytes} limit={FREE_DB_BYTES} />
          <Usage label="الصور والفواتير" bytes={storageBytes} limit={FREE_STORAGE_BYTES} />
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">التفاصيل</summary>
            <div className="mt-2 grid gap-1">
              {h.storage.map((s) => (
                <div key={s.bucket} className="flex justify-between gap-2">
                  <span dir="ltr">{s.bucket}</span>
                  <span>
                    {s.files} ملف · {formatBytes(s.bytes)}
                  </span>
                </div>
              ))}
              <div className="mt-2 font-semibold">أكبر الجداول</div>
              {h.tables.map((t) => (
                <div key={t.name} className="flex justify-between gap-2">
                  <span dir="ltr">{t.name}</span>
                  <span>{formatBytes(t.bytes)}</span>
                </div>
              ))}
            </div>
          </details>
        </section>

        <section aria-label="المهام المجدولة" className={card}>
          <h2 className="text-[17px] font-bold">المهام المجدولة</h2>
          <ul className="flex flex-col divide-y divide-line">
            {h.jobs.map((job) => {
              const tone = jobTone(job);
              return (
                <li key={job.name} className="flex flex-col gap-0.5 py-2">
                  <span className="font-semibold">{JOB_LABELS[job.name] ?? job.name}</span>
                  <span className={`text-sm ${TONE_TEXT[tone]}`}>
                    {!job.active
                      ? "موقوفة"
                      : job.last_run_at
                        ? `آخر تشغيل ${formatDateTime(new Date(job.last_run_at))} · ${job.last_status === "failed" ? "فشل" : "تمام"}`
                        : "لسا ما اشتغلت"}
                    {job.failed_24h > 0 ? ` · فشلت ${job.failed_24h} مرة بآخر 24 ساعة` : ""}
                  </span>
                  {job.last_status === "failed" && job.last_message && (
                    <span dir="ltr" className="text-xs break-all text-muted">
                      {job.last_message}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-label="الدخول" className={card}>
          <h2 className="text-[17px] font-bold">الدخول بآخر 24 ساعة</h2>
          <p>
            {h.logins_24h.ok} دخول ناجح ·{" "}
            <span className={h.logins_24h.failed > 20 ? "font-semibold text-danger-text" : ""}>
              {h.logins_24h.failed} محاولة غلط
            </span>
          </p>
        </section>

        <p className="text-sm text-muted">
          الأخطاء اللي بتصير بالجوالات بتنحفظ بسجلات Vercel (7 أيام)، وIT بيشوفها من هناك.
        </p>
      </div>
    </>
  );
}

function Usage({ label, bytes, limit }: { label: string; bytes: number; limit: number }) {
  const tone = usageTone(bytes, limit);
  const pct = percent(bytes, limit);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between gap-2">
        <span className="font-semibold">{label}</span>
        <span className={TONE_TEXT[tone]}>
          {formatBytes(bytes)} من {formatBytes(limit)} ({pct}%)
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-line-soft" aria-hidden>
        <div className={`h-full ${TONE_BAR[tone]}`} style={{ width: `${Math.min(100, Math.max(1, pct))}%` }} />
      </div>
    </div>
  );
}
