import "server-only";
import { sendPushToStaff } from "@/features/reminders/push";
import type { createAdminClient } from "@/lib/supabase/admin";

type Db = ReturnType<typeof createAdminClient>;

// الساعة بعمّان: التنبيهات اليومية بعد 9 الصبح (مش بنص الليل)
const ammanHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Amman",
  hour: "2-digit",
  hourCycle: "h23",
});
const PURCHASING_ALERT_HOUR = 9;

async function staffWithRole(db: Db, role: "purchasing"): Promise<string[]> {
  const { data, error } = await db
    .from("staff")
    .select("id, staff_roles!staff_roles_staff_id_fkey!inner(role)")
    .eq("is_active", true)
    .eq("staff_roles.role", role);
  if (error) throw new Error(error.message);
  return data.map((s) => s.id);
}

/** بيحجز التنبيه لليوم (alert_log فريد)؛ false = انبعت قبل. */
async function reserve(db: Db, kind: "purchase_shortages", today: string): Promise<boolean> {
  const { data } = await db.from("alert_log").insert({ kind, slot_date: today }).select("id").maybeSingle();
  return !!data;
}

/**
 * مرة باليوم بعد 9 الصبح (من كرون التذكيرات): ملخص النواقص للمشتريات. بينحجز قبل ما ينبعت.
 */
export async function alertPurchasing(
  db: Db,
  now: Date,
  today: string,
): Promise<{ kind: string; recipients: number }[]> {
  if (Number(ammanHour.format(now)) < PURCHASING_ALERT_HOUR) return [];
  const { data: sent } = await db
    .from("alert_log")
    .select("kind")
    .eq("kind", "purchase_shortages")
    .eq("slot_date", today);
  const done = new Set((sent ?? []).map((a) => a.kind));
  const out: { kind: string; recipients: number }[] = [];

  if (!done.has("purchase_shortages")) {
    const { data: short, error } = await db
      .from("v_purchase_materials")
      .select("name, below_min, days_left, on_the_way")
      .or("below_min.eq.true,days_left.lte.3");
    if (error) throw new Error(error.message);
    // اللي انشرى وبانتظار الاستلام ما بنذكّر فيه
    const open = short.filter((m) => Number(m.on_the_way ?? 0) === 0);
    if (open.length > 0 && (await reserve(db, "purchase_shortages", today))) {
      const recipients = await sendPushToStaff(await staffWithRole(db, "purchasing"), {
        title: open.length === 1 ? "مادة وحدة ناقصة اليوم" : `${open.length} مواد ناقصة اليوم`,
        body: open
          .slice(0, 5)
          .map((m) => m.name)
          .join("، "),
        url: "/purchasing/shortages",
        tag: `purchase-shortages-${today}`,
      });
      out.push({ kind: "purchase_shortages", recipients });
    }
  }
  return out;
}
