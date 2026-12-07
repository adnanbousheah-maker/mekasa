"use server";

import { canReadAll, getCurrentStaff } from "@/features/auth/session";
import { unreadCount } from "@/features/notifications/queries";
import { attention } from "./attention";

// الأعداد بتنحسب من كل بيانات النظرة العامة (~25 استعلام)، فمنحفظها دقيقة لكل موظف على السيرفر كمان،
// مش بس بالمتصفح (فتح صفحة من جديد كان يعيد الحساب). الإشعارات غير المقروءة بتضل طازة.
const MAX_AGE_MS = 60_000;
const recent = new Map<string, { at: number; counts: Record<string, number> }>();

/** أعداد القائمة الجانبية. بتنطلب من المتصفح بعد ما الصفحة تبين، مشان ما تبطّئ الحفظ. */
export async function navCountsAction(): Promise<Record<string, number>> {
  const staff = await getCurrentStaff();
  if (!staff || !canReadAll(staff)) return {};
  const hit = recent.get(staff.id);
  const fresh = hit && Date.now() - hit.at < MAX_AGE_MS;
  const [counts, unread] = await Promise.all([
    fresh
      ? hit.counts
      : attention().then(({ counts, urgent }) => {
          const value = { ...counts, urgent };
          recent.set(staff.id, { at: Date.now(), counts: value });
          return value;
        }),
    unreadCount(),
  ]);
  return { ...counts, unread };
}
