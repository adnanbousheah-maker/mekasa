"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

export type VoidResult = { status: "error"; message: string } | { status: "done" };

const voidSchema = z.object({
  kind: z.enum(["production", "dispatch", "count", "waste"]),
  id: z.uuid(),
  reason: z.string().trim().max(300).optional(),
});

const MESSAGES: Record<string, string> = {
  not_allowed: "ما بتقدر تلغي هاد. اطلب من المدير.",
  reason_required: "اكتب السبب (3 أحرف على الأقل).",
  not_in_transit: "هالإخراج انستلم، ما بينلغى. صحّح الاستلام بدل.",
  opening: "أول جرد بالموقع (الرصيد الافتتاحي) ما بينلغى.",
  linked: "هالتالف جزء من استلام أو مرتجع، ما بينلغى من هون.",
};

/** إلغاء تسجيل إنتاج، إخراج ما انستلم، جرد، أو تالف (الأدمن). الدوال بقاعدة البيانات بتفحص مين وإيمتى بنفسها. */
export async function voidDocumentAction(input: z.input<typeof voidSchema>): Promise<VoidResult> {
  await requireStaff();
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "في معلومة ناقصة" };
  const { kind, id, reason } = parsed.data;
  const supabase = await createClient();
  const { error } =
    kind === "production"
      ? await supabase.rpc("void_production", { p_entry_id: id, p_reason: reason || undefined })
      : kind === "dispatch"
        ? await supabase.rpc("cancel_dispatch", { p_dispatch_id: id, p_reason: reason ?? "" })
        : kind === "count"
          ? await supabase.rpc("void_count", { p_count_id: id, p_reason: reason ?? "" })
          : await supabase.rpc("void_waste", { p_waste_id: id, p_reason: reason ?? "" });
  if (error) {
    if (error.hint === "already_voided") {
      refresh();
      return { status: "done" };
    }
    console.error("voidDocument", kind, error);
    const message =
      MESSAGES[error.hint ?? ""] ??
      (error.code === "42501" ? MESSAGES.not_allowed : "ما انلغى. جرّب كمان مرة.");
    return { status: "error", message };
  }
  refresh();
  return { status: "done" };
}
