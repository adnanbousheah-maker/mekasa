"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireStaff } from "@/features/auth/session";
import { once } from "@/lib/submission";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import { notifyPurchasing } from "@/features/purchasing/notify";
import {
  newMaterialSchema,
  rawCountSchema,
  rawReceiptSchema,
  type NewMaterialInput,
  type RawReceiptInput,
  type RawCountInput,
} from "./logic";

export type RawResult = { status: "error"; message: string } | { status: "done" };
export type ReceiptResult = RawResult | { status: "over"; message: string };

const fail = (message: string): RawResult => ({ status: "error", message });

/** استلام كذا مادة من مورد، كلهم مع بعض أو ولا وحدة (record_raw_receipt). */
export async function recordRawReceiptAction(
  input: RawReceiptInput,
  submitKey?: string,
): Promise<ReceiptResult> {
  return once(submitKey, "recordRawReceiptAction", () => recordRawReceiptActionOnce(input));
}

async function recordRawReceiptActionOnce(input: RawReceiptInput): Promise<ReceiptResult> {
  const staff = await requireStaff();
  const parsed = rawReceiptSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "في معلومة ناقصة");
  const r = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_raw_receipt", {
    p_lines: r.lines.map((l) => ({ material_id: l.materialId, unit_id: l.unitId, qty: l.qty })) as Json,
    p_supplier_name: r.supplierName || undefined,
    p_invoice_photo_path: r.invoicePhotoPath ?? undefined,
    p_purchase_order_id: r.purchaseOrderId ?? undefined,
    p_confirm_over: r.confirmOver,
  });
  if (error?.hint === "more_than_ordered") {
    return { status: "over", message: "وصل أكثر من المطلوب بأمر الشراء" };
  }
  if (error?.hint === "order_not_open") return fail("أمر الشراء مش مفتوح (وصل كله أو انسكّر). حدّث الصفحة.");
  if (error) {
    console.error("recordRawReceipt", error);
    return fail(
      error.code === "42501" ? "المواد الأولية لأمين المستودع" : "ما انحفظ الاستلام. جرب كمان مرة.",
    );
  }
  if (r.purchaseOrderId) {
    const { data: order } = await supabase
      .from("purchase_orders")
      .select("number, status")
      .eq("id", r.purchaseOrderId)
      .maybeSingle();
    if (order) {
      await notifyPurchasing(
        {
          title: order.status === "received" ? `وصل ${order.number} كله` : `وصل جزء من ${order.number}`,
          body: `${staff.fullName} استلم ${r.lines.length === 1 ? "مادة وحدة" : `${r.lines.length} مواد`}`,
          url: `/purchasing/orders/${r.purchaseOrderId}`,
          tag: `purchase-received-${r.purchaseOrderId}`,
        },
        { audiences: ["purchasing"], except: staff.id },
      );
    }
  }
  refresh();
  return { status: "done" };
}

/** رسالة واضحة لخطأ جرد المواد: شو صار وشو يعمل الموظف. */
function rawCountErrorMessage(error: { code?: string; hint?: string; message?: string }): string {
  const { code, hint, message = "" } = error;
  if (hint === "stale_count") return "في جرد مواد ثاني انعمل بعد ما فتحت الشاشة. ارجع وافتح الجرد من جديد.";
  if (code === "42501") return "ما إلك صلاحية تجرد المواد الأولية";
  if (message.includes("start time is out of range"))
    return "شاشة الجرد مفتوحة من زمان (أكثر من 12 ساعة). ارجع وافتح الجرد من جديد واكتب الأرقام مرة ثانية.";
  if (message.includes("active material"))
    return "في مادة انوقفت أو تغيّرت من الإدارة وانت بتجرد. ارجع وافتح الجرد من جديد.";
  if (message.includes("unit")) return "في وحدة (تعبئة) انشالت وانت بتجرد. ارجع وافتح الجرد من جديد.";
  return "ما انحفظ الجرد. تأكد من النت وجرب كمان مرة.";
}

export async function submitRawCountAction(input: RawCountInput, submitKey?: string): Promise<RawResult> {
  return once(submitKey, "submitRawCountAction", () => submitRawCountActionOnce(input));
}

async function submitRawCountActionOnce(input: RawCountInput): Promise<RawResult> {
  await requireStaff();
  const parsed = rawCountSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "في معلومة ناقصة");
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_raw_count", {
    // وقت التأكيد = now() بقاعدة البيانات (مش ساعة الجوال)
    p_started_at: parsed.data.countAtSubmit ? undefined : parsed.data.startedAt,
    p_lines: parsed.data.lines.map((l) => ({
      material_id: l.materialId,
      unit_id: l.unitId,
      qty: l.qty,
    })) as Json,
  });
  if (error) {
    console.error("submitRawCount", error);
    return fail(rawCountErrorMessage(error));
  }
  refresh();
  return { status: "done" };
}

export interface ReceiptDuringCount {
  materialId: string;
  qtyBase: number;
  at: string;
  // استلام من مورد، أو صرف (مواد طلعت لفرع)
  type: "receipt" | "issue";
}

/**
 * استلامات من الموردين انسجّلت بعد ما بلّش الجرد (7 ديسمبر: 7 شوالات سكر انستلمت 4:49 والجرد مفتوح
 * من 9:36، فانعدّوا مرتين). الشاشة بتسأل العامل إذا عدّهم قبل التأكيد.
 */
export async function receiptsDuringCountAction(startedAt: string): Promise<ReceiptDuringCount[]> {
  await requireStaff();
  const parsed = z.iso.datetime({ offset: true }).safeParse(startedAt);
  if (!parsed.success) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("raw_movements")
    .select("material_id, qty_base, occurred_at, movement_type")
    .in("movement_type", ["receipt", "issue"])
    .gt("occurred_at", parsed.data)
    .order("occurred_at");
  if (error) {
    console.error("receiptsDuringCount", error);
    return [];
  }
  return data.map((m) => ({
    materialId: m.material_id,
    qtyBase: Number(m.qty_base),
    at: m.occurred_at,
    type: m.movement_type === "issue" ? "issue" : "receipt",
  }));
}

// ─── الأدمن: المواد والتحويلات (RLS للأدمن، والتغييرات بسجل التعديلات) ───

export async function createMaterialAction(input: NewMaterialInput): Promise<RawResult> {
  await requireAdmin();
  const parsed = newMaterialSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "في معلومة ناقصة");
  const m = parsed.data;
  const supabase = await createClient();
  const { data: last } = await supabase
    .from("raw_materials")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data, error } = await supabase
    .from("raw_materials")
    .insert({
      name: m.name,
      base_unit: m.baseUnit,
      min_qty: m.minQty,
      sort_order: (last?.sort_order ?? 0) + 1,
    })
    .select("id")
    .single();
  if (error) return fail(error.code === "23505" ? "في مادة بنفس الاسم" : "ما انحفظت المادة");
  if (m.unitName && m.unitFactor) {
    const { error: unitError } = await supabase
      .from("raw_material_units")
      .insert({ material_id: data.id, unit_name: m.unitName, factor_to_base: m.unitFactor });
    if (unitError) return fail("انحفظت المادة بس التحويل لا. ضيفه من الجدول.");
  }
  refresh();
  return { status: "done" };
}

const idSchema = z.uuid();

export async function updateMaterialMinAction(materialId: string, value: string): Promise<RawResult> {
  await requireAdmin();
  const parsed = z.coerce
    .number()
    .min(0)
    .max(1_000_000)
    .safeParse(value.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));
  if (!idSchema.safeParse(materialId).success || !parsed.success || value.trim() === "")
    return fail("اكتب رقم صحيح");
  const supabase = await createClient();
  const { error } = await supabase
    .from("raw_materials")
    .update({ min_qty: parsed.data })
    .eq("id", materialId);
  if (error) return fail("ما انحفظ");
  refresh();
  return { status: "done" };
}

/** اسم المادة (الأدمن). التاريخ مربوط بالرقم، فالحركات القديمة بتبين بالاسم الجديد. */
export async function updateMaterialNameAction(materialId: string, value: string): Promise<RawResult> {
  await requireAdmin();
  const name = z.string().trim().min(1, "اكتب الاسم").max(80, "الاسم طويل كثير").safeParse(value);
  if (!idSchema.safeParse(materialId).success) return fail("المادة مش موجودة");
  if (!name.success) return fail(name.error.issues[0]?.message ?? "اكتب الاسم");
  const supabase = await createClient();
  const { error } = await supabase.from("raw_materials").update({ name: name.data }).eq("id", materialId);
  if (error) return fail(error.code === "23505" ? "في مادة بنفس الاسم" : "ما انحفظ");
  refresh();
  return { status: "done" };
}

export async function addUnitAction(
  materialId: string,
  unitName: string,
  factor: number,
): Promise<RawResult> {
  await requireAdmin();
  const name = z.string().trim().min(1).max(20).safeParse(unitName);
  const f = z.number().positive().max(100_000).safeParse(factor);
  if (!idSchema.safeParse(materialId).success || !name.success || !f.success)
    return fail("اكتب اسم الوحدة وكم بتساوي");
  const supabase = await createClient();
  const { error } = await supabase
    .from("raw_material_units")
    .insert({ material_id: materialId, unit_name: name.data, factor_to_base: f.data });
  if (error?.code === "23505") {
    // وحدة انشالت قبل بنفس الاسم: بترجع بالحجم الجديد
    const { data: back } = await supabase
      .from("raw_material_units")
      .update({ is_active: true, factor_to_base: f.data })
      .eq("material_id", materialId)
      .eq("unit_name", name.data)
      .eq("is_active", false)
      .select("id");
    if (!back?.length) return fail("الوحدة موجودة");
  } else if (error) return fail("ما انحفظت الوحدة");
  refresh();
  return { status: "done" };
}

/** تعديل تعبئة (الاسم والحجم). الحركات القديمة ما بتتغير لأن كميتها محفوظة بالوحدة الأساسية. */
/**
 * تعديل تعبئة: الاسم مباشرة، والحجم عن طريق admin_change_unit_size (سبب إجباري) اللي بتعيد حساب
 * الجرودات القديمة بنفس عدد التعبئات، والحد الأدنى بنفس العدد إذا `scaleMin`.
 */
export async function updateUnitAction(
  unitId: string,
  unitName: string,
  factor: number,
  sizeChange?: { reason: string; scaleMin: boolean },
): Promise<RawResult> {
  await requireAdmin();
  const name = z.string().trim().min(1).max(20).safeParse(unitName);
  const f = z.number().positive().max(100_000).safeParse(factor);
  if (!idSchema.safeParse(unitId).success || !name.success || !f.success)
    return fail("اكتب اسم الوحدة وكم بتساوي");
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("raw_material_units")
    .select("factor_to_base")
    .eq("id", unitId)
    .maybeSingle();
  if (readError || !current) return fail("الوحدة مش موجودة");

  if (Number(current.factor_to_base) !== f.data) {
    const reason = sizeChange?.reason.trim() ?? "";
    if (reason.length < 3) return fail("اكتب سبب تغيير الحجم");
    const { error } = await supabase.rpc("admin_change_unit_size", {
      p_unit_id: unitId,
      p_factor: f.data,
      p_reason: reason,
      p_scale_min: sizeChange?.scaleMin ?? true,
    });
    if (error) return fail("ما تغيّر الحجم");
  }

  const { error } = await supabase
    .from("raw_material_units")
    .update({ unit_name: name.data })
    .eq("id", unitId);
  if (error) return fail(error.code === "23505" ? "في وحدة بنفس الاسم لهالمادة" : "ما انحفظت الوحدة");
  refresh();
  return { status: "done" };
}

/** شيل تعبئة: بتختفي من الاختيار، والحركات القديمة بتضل. */
export async function setUnitActiveAction(unitId: string, active: boolean): Promise<RawResult> {
  await requireAdmin();
  if (!idSchema.safeParse(unitId).success || typeof active !== "boolean") return fail("الوحدة مش موجودة");
  const supabase = await createClient();
  const { error } = await supabase.from("raw_material_units").update({ is_active: active }).eq("id", unitId);
  if (error) return fail("ما انحفظ");
  refresh();
  return { status: "done" };
}

export async function setMaterialActiveAction(materialId: string, active: boolean): Promise<RawResult> {
  await requireAdmin();
  if (!idSchema.safeParse(materialId).success || typeof active !== "boolean") return fail("المادة مش موجودة");
  const supabase = await createClient();
  const { error } = await supabase.from("raw_materials").update({ is_active: active }).eq("id", materialId);
  if (error) return fail("ما انحفظ");
  refresh();
  return { status: "done" };
}

const correctionSchema = z.object({
  lineId: z.uuid(),
  unitId: z.uuid().nullable(),
  qty: z.number().min(0, "الكمية مش منطقية").max(100000, "الكمية كبيرة كثير"),
  reason: z.string().trim().min(3, "اكتب السبب (3 أحرف على الأقل)").max(300),
});

/** الأدمن بيصحّح سطر بجرد مواد مؤكد، بسبب إجباري. بينسجل بسجل التعديلات باسمه. */
export async function correctRawCountLineAction(input: z.input<typeof correctionSchema>): Promise<RawResult> {
  await requireAdmin();
  const parsed = correctionSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "في معلومة ناقصة");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_correct_raw_count_line", {
    p_line_id: parsed.data.lineId,
    // null = الوحدة الأساسية (الأنواع المولّدة ما بتعرف إنه بيقبل null)
    p_unit_id: parsed.data.unitId as string,
    p_qty: parsed.data.qty,
    p_reason: parsed.data.reason,
  });
  if (error) {
    console.error("correctRawCountLine", error);
    if (error.code === "42501") return fail("التصحيح للأدمن بس");
    return fail(error.code === "23514" ? "في معلومة مش منطقية" : "ما انحفظ. جرّب كمان مرة.");
  }
  refresh();
  return { status: "done" };
}

// ─── طلب مواد خام من الفروع (2 ديسمبر) ────────────────────────────────

const rawRequestSchema = z.object({
  note: z.string().trim().max(200).default(""),
  lines: z
    .array(z.object({ materialId: z.uuid(), qty: z.number().positive().max(10000, "الكمية كبيرة كثير") }))
    .min(1, "اكتب كمية لمادة وحدة على الأقل"),
});

export async function createRawRequestAction(
  input: z.input<typeof rawRequestSchema>,
  submitKey?: string,
): Promise<RawResult> {
  return once(submitKey, "createRawRequestAction", () => createRawRequestActionOnce(input));
}

async function createRawRequestActionOnce(input: z.input<typeof rawRequestSchema>): Promise<RawResult> {
  await requireStaff();
  const parsed = rawRequestSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "في معلومة ناقصة");
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_raw_request", {
    p_lines: parsed.data.lines.map((l) => ({ material_id: l.materialId, qty: l.qty })) as Json,
    p_note: parsed.data.note || undefined,
  });
  if (error) {
    console.error("createRawRequest", error);
    if (error.hint === "not_orderable") return fail("في مادة ما بتنطلب من الفروع");
    if (error.hint === "whole_packs") return fail("اطلب عدد كامل من التعبئة (مثلاً كراتين كاملة)");
    if (error.code === "42501") return fail("الطلب لموظفين الفروع");
    return fail("ما انبعت. جرّب كمان مرة.");
  }
  refresh();
  return { status: "done" };
}

const rawDispatchSchema = z.object({
  requestId: z.uuid(),
  lines: z.array(z.object({ lineId: z.uuid(), sent: z.number().min(0).max(10000) })),
});

export async function dispatchRawRequestAction(input: z.input<typeof rawDispatchSchema>): Promise<RawResult> {
  await requireStaff();
  const parsed = rawDispatchSchema.safeParse(input);
  if (!parsed.success) return fail("في كمية مش منطقية");
  const supabase = await createClient();
  const { error } = await supabase.rpc("dispatch_raw_request", {
    p_request_id: parsed.data.requestId,
    p_lines: parsed.data.lines.map((l) => ({ line_id: l.lineId, sent: l.sent })) as Json,
  });
  if (error) {
    console.error("dispatchRawRequest", error);
    if (error.code === "42501") return fail("التطليع لأمين المستودع بالمصنع");
    return fail(error.code === "23514" ? "الطلب مش مفتوح" : "ما انحفظ. جرّب كمان مرة.");
  }
  refresh();
  return { status: "done" };
}

const rawReceiveSchema = z.object({
  requestId: z.uuid(),
  lines: z.array(z.object({ lineId: z.uuid(), received: z.number().min(0).max(10000) })).min(1),
});

/** الفرع بيستلم المواد الخام اللي طلعتله: شو وصل فعلاً لكل مادة (20 ديسمبر). */
export async function receiveRawRequestAction(
  input: z.input<typeof rawReceiveSchema>,
  submitKey?: string,
): Promise<RawResult> {
  return once(submitKey, "receiveRawRequestAction", () => receiveRawRequestActionOnce(input));
}

async function receiveRawRequestActionOnce(input: z.input<typeof rawReceiveSchema>): Promise<RawResult> {
  await requireStaff();
  const parsed = rawReceiveSchema.safeParse(input);
  if (!parsed.success) return fail("في كمية مش منطقية");
  const supabase = await createClient();
  const { error } = await supabase.rpc("receive_raw_request", {
    p_request_id: parsed.data.requestId,
    p_lines: parsed.data.lines.map((l) => ({ line_id: l.lineId, received: l.received })) as Json,
  });
  if (error) {
    console.error("receiveRawRequest", error);
    if (error.code === "42501") return fail("الاستلام لموظفين الفرع اللي طلب");
    if (error.hint === "not_in_transit") return fail("هالطلب انستلم من قبل");
    return fail("ما انحفظ. جرّب كمان مرة.");
  }
  refresh();
  return { status: "done" };
}

export async function cancelRawRequestAction(requestId: string): Promise<RawResult> {
  await requireStaff();
  if (!idSchema.safeParse(requestId).success) return fail("الطلب مش موجود");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_raw_request", { p_request_id: requestId });
  if (error) return fail(error.code === "23514" ? "الطلب طلع أو انلغى" : "ما انحفظ");
  refresh();
  return { status: "done" };
}

/** الأدمن: المادة بتنطلب من الفروع أو لأ. */
export async function setMaterialBranchOrderableAction(materialId: string, on: boolean): Promise<RawResult> {
  await requireAdmin();
  if (!idSchema.safeParse(materialId).success || typeof on !== "boolean") return fail("المادة مش موجودة");
  const supabase = await createClient();
  const { error } = await supabase
    .from("raw_materials")
    .update({ branch_orderable: on })
    .eq("id", materialId);
  if (error) return fail("ما انحفظ");
  refresh();
  return { status: "done" };
}

/** الأدمن: الفروع بتطلب المادة بتعبئة (مثلاً كرتونة)، أو null = بالوحدة الأساسية. */
export async function setBranchOrderUnitAction(
  materialId: string,
  unitId: string | null,
): Promise<RawResult> {
  await requireAdmin();
  if (!idSchema.safeParse(materialId).success || (unitId !== null && !idSchema.safeParse(unitId).success)) {
    return fail("المادة مش موجودة");
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("raw_materials")
    .update({ branch_order_unit_id: unitId })
    .eq("id", materialId);
  if (error) return fail(error.code === "23514" ? "هالتعبئة مش لهالمادة أو مشالة" : "ما انحفظ");
  refresh();
  return { status: "done" };
}

/** سعر المادة بالتعبئة (أو بالوحدة الأساسية لما unitId فاضي). الأدمن بس، وكل سعر صف جديد. */
export async function setMaterialPriceAction(
  materialId: string,
  unitId: string | null,
  value: string,
): Promise<RawResult> {
  await requireAdmin();
  const text = value
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace("٫", ".");
  const parsed = z.coerce.number().min(0).max(100_000).safeParse(text);
  if (
    text === "" ||
    !parsed.success ||
    !idSchema.safeParse(materialId).success ||
    (unitId !== null && !idSchema.safeParse(unitId).success)
  )
    return fail("اكتب السعر بالدينار، مثلاً 24.5");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_raw_material_price", {
    p_material: materialId,
    p_unit: unitId as string,
    p_price: parsed.data,
  });
  if (error) return fail(error.code === "42501" ? "الأسعار للأدمن بس" : "ما انحفظ");
  refresh();
  return { status: "done" };
}
