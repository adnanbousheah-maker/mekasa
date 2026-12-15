import "server-only";
import { createClient } from "@/lib/supabase/server";

export type VoidKind = "production" | "dispatch" | "count";

export interface VoidInfo {
  reason: string;
  voidedAt: string;
  voidedBy: string;
}

/** المستندات الملغية من نوع (الإنتاج، الإخراج، الجرد)، بالـ RLS على مواقع الموظف. */
export async function voidedIds(kind: VoidKind, ids?: string[]): Promise<Set<string>> {
  if (ids && ids.length === 0) return new Set();
  const supabase = await createClient();
  let query = supabase.from("document_voids").select("document_id").eq("kind", kind);
  if (ids) query = query.in("document_id", ids);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load voids: ${error.message}`);
  return new Set(data.map((v) => v.document_id));
}

/** تفاصيل إلغاء مستند واحد (مين وإيمتى وليش)، أو null. */
export async function voidInfo(kind: VoidKind, id: string): Promise<VoidInfo | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("document_voids")
    .select("reason, voided_at, staff:staff!document_voids_voided_by_fkey(full_name)")
    .eq("kind", kind)
    .eq("document_id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load void: ${error.message}`);
  if (!data) return null;
  return { reason: data.reason, voidedAt: data.voided_at, voidedBy: data.staff?.full_name ?? "" };
}
