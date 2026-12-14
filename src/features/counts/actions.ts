"use server";

import { refresh } from "next/cache";
import { requireAdmin, requireStaff } from "@/features/auth/session";
import { packagingStore } from "@/features/packaging/queries";
import { countErrorMessage } from "./errors";
import { once } from "@/lib/submission";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import { z } from "zod";
import {
  correctionSchema,
  MAX_COUNT_PIECES,
  MAX_COUNT_VALUE,
  submitCountSchema,
  toRpcLines,
  type SubmitCountInput,
} from "./schemas";

export type SubmitCountResult = { status: "error"; message: string } | { status: "done"; countId: string };

/** الرقم اللي رفضه الفحص: "رقم القطع عند السطر 3: 12000 (أكبر رقم 9999)". */
function schemaMessage(issues: { path: PropertyKey[]; message: string }[], input: SubmitCountInput): string {
  const issue = issues[0];
  if (!issue) return "في معلومة ناقصة. ارجع وجرب كمان مرة.";
  const [where, index, field] = issue.path;
  if (where === "lines" && typeof index === "number") {
    const line = input.lines?.[index] as Record<string, unknown> | undefined;
    const value = typeof field === "string" ? line?.[field] : undefined;
    return `${issue.message}، وانكتب ${String(value ?? "")}. صحّح الرقم وأكّد كمان مرة.`;
  }
  return "في معلومة ناقصة. ارجع للرئيسية وافتح الجرد من جديد.";
}

/** تأكيد الجرد: كل شي بدالة submit_count (الجرد وأسطره وحركاته مع بعض). الموقع من الجلسة. */
export async function submitCountAction(
  input: SubmitCountInput,
  submitKey?: string,
): Promise<SubmitCountResult> {
  return once(submitKey, "submitCountAction", () => submitCountActionOnce(input));
}

async function submitCountActionOnce(input: SubmitCountInput): Promise<SubmitCountResult> {
  const staff = await requireStaff();
  if (!staff.location) return { status: "error", message: "حسابك مش مربوط بموقع" };

  const parsed = submitCountSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: schemaMessage(parsed.error.issues, input) };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_count", {
    p_location_id: staff.location.id,
    p_lines: toRpcLines(parsed.data.lines) as Json,
    // وقت التأكيد = now() بقاعدة البيانات (مش ساعة الجوال)
    p_started_at: parsed.data.countAtSubmit ? undefined : parsed.data.startedAt,
    p_schedule_id: parsed.data.scheduleId ?? undefined,
    p_method: parsed.data.method,
    p_photo_path: parsed.data.photoPath ?? undefined,
    p_form_version_id: parsed.data.formVersionId ?? undefined,
  });
  if (error) {
    console.error("submitCount", error);
    return { status: "error", message: countErrorMessage(error) };
  }
  refresh();
  return { status: "done", countId: data };
}

export interface MovementDuringCount {
  productId: string;
  type: "waste" | "production" | "dispatch_out" | "receipt_in" | "return_to_stock" | "admin_correction";
  qtyPieces: number;
  at: string;
}

const DURING_TYPES = [
  "waste",
  "production",
  "dispatch_out",
  "receipt_in",
  "return_to_stock",
  "admin_correction",
] as const;

/**
 * حركات الستوك بالموقع بعد ما بلّش الجرد (استلام، تالف، إنتاج، إخراج…). المتوقع بينحسب على وقت
 * البداية، فإذا الموظف عدّها مع الموجود بتنحسب مرتين. الشاشة بتسأله قبل التأكيد.
 * `packaging` = مستودع التغليف، وإلا موقع الموظف.
 */
export async function movementsDuringCountAction(
  startedAt: string,
  place: "staff" | "packaging" = "staff",
): Promise<MovementDuringCount[]> {
  const staff = await requireStaff();
  const parsed = z.iso.datetime({ offset: true }).safeParse(startedAt);
  if (!parsed.success) return [];
  let locationId = staff.location?.id;
  if (place === "packaging") {
    locationId = (await packagingStore())?.id;
  }
  if (!locationId) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_movements")
    .select("product_id, movement_type, qty_pieces, occurred_at")
    .eq("location_id", locationId)
    .in("movement_type", [...DURING_TYPES])
    .gt("occurred_at", parsed.data)
    .order("occurred_at")
    .limit(500);
  if (error) {
    console.error("movementsDuringCount", error);
    return [];
  }
  return data.map((m) => ({
    productId: m.product_id,
    type: m.movement_type as MovementDuringCount["type"],
    qtyPieces: m.qty_pieces,
    at: m.occurred_at,
  }));
}

export type CorrectionResult = { status: "error"; message: string } | { status: "done" };

/** تصحيح الأدمن لسطر بجرد مؤكد، مع سبب إجباري (بيتسجل بسجل التعديلات). */
export async function correctCountLineAction(input: {
  lineId: string;
  wholeCakes: number;
  loosePieces: number;
  reason: string;
}): Promise<CorrectionResult> {
  await requireAdmin();
  const parsed = correctionSchema.safeParse(input);
  if (!parsed.success)
    return { status: "error", message: parsed.error.issues[0]?.message ?? "القيمة مش صحيحة" };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_correct_count_line", {
    p_line_id: parsed.data.lineId,
    p_whole_cakes: parsed.data.wholeCakes,
    p_loose_pieces: parsed.data.loosePieces,
    p_reason: parsed.data.reason,
  });
  if (error) {
    console.error("correctCountLine", error);
    return {
      status: "error",
      message: error.code === "23514" ? "الرقم مش منطقي لهالصنف" : "ما انحفظ التعديل",
    };
  }
  refresh();
  return { status: "done" };
}

const addLineSchema = z.object({
  countId: z.uuid(),
  productId: z.uuid(),
  productionDate: z.iso.date().nullable(),
  frozen: z.boolean(),
  wholeCakes: z.number().int().min(0).max(MAX_COUNT_VALUE),
  loosePieces: z.number().int().min(0).max(MAX_COUNT_PIECES),
  reason: z.string().trim().min(3, "اكتب السبب (3 أحرف على الأقل)").max(300),
});

/** الأدمن بيضيف صنف ما انعدّ لجرد مؤكد (مثلاً كان موقوف وقت الجرد). */
export async function addCountLineAction(input: z.input<typeof addLineSchema>): Promise<CorrectionResult> {
  await requireAdmin();
  const parsed = addLineSchema.safeParse(input);
  if (!parsed.success)
    return { status: "error", message: parsed.error.issues[0]?.message ?? "القيمة مش صحيحة" };
  const l = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_add_count_line", {
    p_count_id: l.countId,
    p_product_id: l.productId,
    // بالفروع ما في دفعة: null (الدالة بتتجاهله)
    p_production_date: l.productionDate as string,
    p_frozen: l.frozen,
    p_whole_cakes: l.wholeCakes,
    p_loose_pieces: l.loosePieces,
    p_reason: l.reason,
  });
  if (error) {
    console.error("addCountLine", error);
    const message =
      error.hint === "already_counted"
        ? "هالصنف (بهالدفعة) موجود بالجرد. عدّله من الجدول."
        : error.hint === "production_date"
          ? "اختار تاريخ الإنتاج"
          : error.code === "23514"
            ? "التاريخ أو الرقم مش منطقي لهالصنف"
            : "ما انحفظ";
    return { status: "error", message };
  }
  refresh();
  return { status: "done" };
}

const editCountSchema = z.object({
  countId: z.uuid(),
  lines: z
    .array(
      z.object({
        lineId: z.uuid(),
        wholeCakes: z.number().int().min(0).max(MAX_COUNT_VALUE),
        loosePieces: z.number().int().min(0).max(MAX_COUNT_PIECES),
      }),
    )
    .max(400),
});

/** الموظف بيعدّل جرده خلال ربع ساعة (staff_edit_count بتفحص الوقت والموقع، وإنه آخر جرد). */
export async function editCountAction(input: z.input<typeof editCountSchema>): Promise<SubmitCountResult> {
  await requireStaff();
  const parsed = editCountSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "في رقم أكبر من المسموح (999 كيكة أو 9999 قطعة)." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_edit_count", {
    p_count_id: parsed.data.countId,
    p_lines: parsed.data.lines.map((l) => ({
      line_id: l.lineId,
      whole_cakes: l.wholeCakes,
      loose_pieces: l.loosePieces,
    })) as Json,
  });
  if (error) {
    console.error("editCount", error);
    return { status: "error", message: countErrorMessage(error) };
  }
  refresh();
  return { status: "done", countId: parsed.data.countId };
}

/** الأدمن بيعتمد فرق الجرد بعد ما يتأكد إنه حقيقي: بيشيل التنبيه وما بيغيّر الستوك. */
export async function approveCountAction(countId: string, note: string): Promise<CorrectionResult> {
  await requireAdmin();
  if (!z.uuid().safeParse(countId).success) return { status: "error", message: "الجرد مش موجود" };
  const clean = note.trim().slice(0, 300);
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_approve_count", {
    p_count_id: countId,
    p_note: clean || undefined,
  });
  if (error) {
    console.error("approveCount", error);
    return { status: "error", message: "ما انحفظ. جرّب كمان مرة." };
  }
  refresh();
  return { status: "done" };
}
