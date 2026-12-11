import "server-only";
import { sendPushToStaff } from "@/features/reminders/push";
import type { createAdminClient } from "@/lib/supabase/admin";
import { formatLongDate } from "@/lib/time";

type Db = ReturnType<typeof createAdminClient>;

// الساعة بعمّان: التنبيهات اليومية بعد 9 الصبح (مش بنص الليل)
const ammanHour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Amman", hour: "2-digit", hourCycle: "h23" });
const PURCHASING_ALERT_HOUR = 9;

async function staffWithRole(db: Db, role: "purchasing" | "admin"): Promise<string[]> {
  const { data, error } = await db
    .from("staff")
    .select("id, staff_roles!staff_roles_staff_id_fkey!inner(role)")
    .eq("is_active", true)
    .eq("staff_roles.role", role);
  if (error) throw new Error(error.message);
  return data.map((s) => s.id);
}

/** بيحجز التنبيه لليوم (alert_log فريد)؛ false = انبعت قبل. */
async function reserve(db: Db, kind: "purchase_late" | "purchase_shortages", today: string): Promise<boolean> {
  const { data } = await db.from("alert_log").insert({ kind, slot_date: today }).select("id").maybeSingle();
  return !!data;
}

/**
 * مرة باليوم بعد 9 الصبح (من كرون التذكيرات): أوامر الشراء اللي فات يوم وصولها (للمشتريات والأدمن)،
 * وملخص النواقص (للمشتريات). كل واحد لحاله، وبينحجز قبل ما ينبعت.
 */
export async function alertPurchasing(db: Db, now: Date, today: string): Promise<{ kind: string; recipients: number }[]> {
  if (Number(ammanHour.format(now)) < PURCHASING_ALERT_HOUR) return [];
  const { data: sent } = await db
    .from("alert_log")
    .select("kind")
    .in("kind", ["purchase_late", "purchase_shortages"])
    .eq("slot_date", today);
  const done = new Set((sent ?? []).map((a) => a.kind));
  const out: { kind: string; recipients: number }[] = [];

  if (!done.has("purchase_late")) {
    const { data: late, error } = await db
      .from("purchase_orders")
      .select("number, supplier_name, expected_on")
      .in("status", ["sent", "partly_received"])
      .lt("expected_on", today)
      .order("expected_on");
    if (error) throw new Error(error.message);
    if (late.length > 0 && (await reserve(db, "purchase_late", today))) {
      const [buyers, admins] = await Promise.all([staffWithRole(db, "purchasing"), staffWithRole(db, "admin")]);
      const recipients = await sendPushToStaff([...buyers, ...admins], {
        title: late.length === 1 ? `أمر شراء متأخر: ${late[0]!.number}` : `${late.length} أوامر شراء متأخرة`,
        body: late
          .slice(0, 4)
          .map((o) => `${o.number} ${o.supplier_name} (${formatLongDate(o.expected_on!)})`)
          .join(" · "),
        url: "/purchasing/orders?late=1",
        tag: `purchase-late-${today}`,
      });
      out.push({ kind: "purchase_late", recipients });
    }
  }

  if (!done.has("purchase_shortages")) {
    const { data: short, error } = await db
      .from("v_purchase_materials")
      .select("name, below_min, days_left, on_the_way")
      .or("below_min.eq.true,days_left.lte.3");
    if (error) throw new Error(error.message);
    // اللي عليه أمر بالطريق ما بنذكّر فيه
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
