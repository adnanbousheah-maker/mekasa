import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { durationPhrase, HEARTBEAT_STALE_MINUTES } from "./heartbeat-logic";
import { sendPushToStaff } from "./push";

/**
 * بعد كل تشغيل ناجح للتذكيرات: النبضة. إذا الفرق عن اللي قبلها 10 دقايق وأكثر، التذكيرات كانت
 * واقفة، فبنبعت لـ IT قديش وقفت (الإشعار الوحيد اللي ممكن يوصل، لأنه وهي واقفة ما في شي بيشتغل).
 */
export async function recordHeartbeat(db: ReturnType<typeof createAdminClient>, now: Date): Promise<void> {
  const { data: previous } = await db
    .from("cron_heartbeats")
    .select("last_ok_at")
    .eq("name", "reminders")
    .maybeSingle();
  const gapSeconds = previous
    ? Math.max(0, Math.round((now.getTime() - new Date(previous.last_ok_at).getTime()) / 1000))
    : null;
  await db
    .from("cron_heartbeats")
    .upsert({ name: "reminders", last_ok_at: now.toISOString(), last_gap_seconds: gapSeconds });

  if (gapSeconds === null || gapSeconds < HEARTBEAT_STALE_MINUTES * 60) return;
  const { data: it } = await db
    .from("staff")
    .select("id, staff_roles!staff_roles_staff_id_fkey!inner(role)")
    .eq("is_active", true)
    .eq("staff_roles.role", "it_admin");
  if (!it?.length) return;
  await sendPushToStaff(
    it.map((s) => s.id),
    {
      title: "التذكيرات رجعت",
      body: `التذكيرات والتنبيهات كانت واقفة ${durationPhrase(Math.round(gapSeconds / 60))}. شوف صفحة صحة النظام.`,
      url: "/admin/it/health",
      tag: "cron-recovered",
    },
  );
}
