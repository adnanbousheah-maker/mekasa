import "server-only";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

function withImpliedRoles(roles: AppRole[]): AppRole[] {
  const all = new Set(roles);
  if (all.has("branch_manager")) all.add("branch_staff");
  if (all.has("factory_manager")) {
    all.add("storekeeper");
    all.add("dispatcher");
  }
  return [...all];
}

type AppRole = Database["public"]["Enums"]["app_role"];
type LocationKind = Database["public"]["Enums"]["location_kind"];

export interface CurrentStaff {
  id: string;
  fullName: string;
  roles: AppRole[];
  location: { id: string; name: string; kind: LocationKind } | null;
}

/**
 * الموظف الداخل حالياً، مقروء بجلسته (RLS). الموقوف بيرجع null حتى لو جلسته لسا شغالة.
 * ما في كاش بين الطلبات عن قصد: الإيقاف لازم يبين من أول ضغطة.
 */
export const getCurrentStaff = cache(async (): Promise<CurrentStaff | null> => {
  // الجلسة (ووقتها) لكل طلب لحاله: Next ما بيحاول يجهز هالجزء مسبقاً
  await connection();
  // React cache ما بيشتغل بالـ server actions وroute handlers (مش render)، فكل استعلام جواهم
  // كان يعيد "مين الموظف" (17 مرة بأعداد القائمة). منحفظه لنفس الطلب ونفس كوكي الجلسة بس.
  const store = await cookies();
  const key = sessionKey(store.getAll());
  const hit = perRequest.get(store);
  if (hit && hit.key === key) return hit.staff;
  const staff = loadCurrentStaff();
  perRequest.set(store, { key, staff });
  staff.catch(() => perRequest.delete(store));
  return staff;
});

const perRequest = new WeakMap<object, { key: string; staff: Promise<CurrentStaff | null> }>();

function sessionKey(all: { name: string; value: string }[]): string {
  return all
    .filter((c) => c.name.startsWith("sb-"))
    .map((c) => `${c.name}=${c.value}`)
    .join(";");
}

async function loadCurrentStaff(): Promise<CurrentStaff | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return null;

  const { data, error } = await supabase
    .from("staff")
    .select(
      "id, full_name, is_active, location:locations(id, name, kind), staff_roles!staff_roles_staff_id_fkey(role)",
    )
    .eq("id", userId)
    .maybeSingle();

  if (error) throw new Error(`Could not load the signed-in staff member: ${error.message}`);
  if (!data || !data.is_active) return null;

  const roles = data.staff_roles.map((r) => r.role);
  return {
    id: data.id,
    fullName: data.full_name,
    // مسؤول الفرع بيعمل كل شغل موظف الفرع، ومسؤول المصنع شغل أمين المستودع والإخراج (نفس has_role)
    roles: withImpliedRoles(roles),
    location: data.location,
  };
}

/** للصفحات: إذا ما في موظف فعّال، بنطلع الجلسة (لو موقوف) وبنروح على شاشة الدخول. */
export async function requireStaff(): Promise<CurrentStaff> {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/auth/signout");
  return staff;
}

/** بيقرأ كل لوحة الإدارة: الأدمن والمدير العام (المدير العام ما بيعدّل). */
export function canReadAll(staff: CurrentStaff): boolean {
  return staff.roles.includes("admin") || staff.roles.includes("general_manager");
}

export function canEdit(staff: CurrentStaff): boolean {
  return staff.roles.includes("admin");
}

/** سوبر أدمن IT (صاحب المشروع): التصفير والمزايا المخفية. */
export function isItAdmin(staff: CurrentStaff): boolean {
  return staff.roles.includes("it_admin");
}

/** مسؤول المشتريات (11 ديسمبر): المواد الأولية والطلبات والأوامر. الأدمن كمان بيكتب. */
export function canPurchase(staff: CurrentStaff): boolean {
  return staff.roles.includes("purchasing") || staff.roles.includes("admin");
}

/** صفحات المشتريات: المشتريات للكتابة، والأدمن والمدير العام قراءة كمان. */
export async function requirePurchasing(): Promise<CurrentStaff> {
  const staff = await requireStaff();
  if (!canPurchase(staff) && !canReadAll(staff)) redirect("/");
  return staff;
}

/** لصفحات وقراءات لوحة الإدارة. الكتابة لازم requireAdmin. */
export async function requireManager(): Promise<CurrentStaff> {
  const staff = await requireStaff();
  if (!canReadAll(staff)) redirect("/");
  return staff;
}

/** صفحة IT وأفعالها. */
export async function requireItAdmin(): Promise<CurrentStaff> {
  const staff = await requireStaff();
  if (!isItAdmin(staff)) redirect("/");
  return staff;
}

/** للكتابة وصفحات الإعدادات والموظفين: الأدمن بس. */
export async function requireAdmin(): Promise<CurrentStaff> {
  const staff = await requireStaff();
  if (!staff.roles.includes("admin")) redirect("/");
  return staff;
}
