import "server-only";
import { sendPushToStaff } from "@/features/reminders/push";
import type { PushMessage } from "@/features/reminders/subscription";
import { createAdminClient } from "@/lib/supabase/admin";

type Audience = "purchasing" | "factory_store" | "admins";

/** الموظفين الفعّالين لكل جهة: المشتريات، أمناء المستودع بالمصنع (ومسؤول المصنع)، أو الأدمن. */
async function staffFor(audience: Audience): Promise<string[]> {
  const db = createAdminClient();
  if (audience === "factory_store") {
    const { data, error } = await db
      .from("staff")
      .select("id, location:locations!inner(kind), staff_roles!staff_roles_staff_id_fkey!inner(role)")
      .eq("is_active", true)
      .eq("location.kind", "factory")
      .in("staff_roles.role", ["storekeeper", "factory_manager"]);
    if (error) throw new Error(error.message);
    return data.map((s) => s.id);
  }
  const { data, error } = await db
    .from("staff")
    .select("id, staff_roles!staff_roles_staff_id_fkey!inner(role)")
    .eq("is_active", true)
    .eq("staff_roles.role", audience === "admins" ? "admin" : "purchasing");
  if (error) throw new Error(error.message);
  return data.map((s) => s.id);
}

/**
 * إشعار المشتريات (بعد ما الدالة تنجح). الإشعار ما بيوقّف الحفظ: أي خطأ بينكتب بالسجل بس.
 * `to` = موظفين بالاسم (مثلاً اللي طلب)، و/أو جهات.
 */
export async function notifyPurchasing(
  message: PushMessage,
  to: { staffIds?: (string | null | undefined)[]; audiences?: Audience[]; except?: string },
): Promise<void> {
  try {
    const groups = await Promise.all((to.audiences ?? []).map(staffFor));
    const ids = [...(to.staffIds ?? []), ...groups.flat()].filter(
      (id): id is string => !!id && id !== to.except,
    );
    await sendPushToStaff(ids, message);
  } catch (error) {
    console.error("purchasing: notification failed", error);
  }
}
