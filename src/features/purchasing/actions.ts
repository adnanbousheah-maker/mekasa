"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { canPurchase, requireStaff } from "@/features/auth/session";
import { once } from "@/lib/submission";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import { purchaseSchema, reasonSchema, type PurchaseInput } from "./logic";
import { notifyPurchasing } from "./notify";

export type PurchaseResult = { status: "error"; message: string } | { status: "done"; id?: string };

const fail = (message: string): PurchaseResult => ({ status: "error", message });
const id = z.uuid();

type DbError = { code?: string; hint?: string | null; message: string };

function errorMessage(error: DbError, fallback: string): string {
  if (error.code === "42501") return "هاد الشي مش من صلاحياتك";
  switch (error.hint) {
    case "reason_required":
      return "اكتب السبب (3 أحرف على الأقل)";
    case "not_cancellable":
      return "وصل شي على هالشراء، فما بينلغى. سكّر الباقي بدل الإلغاء.";
    case "order_not_open":
      return "الشراء مش مفتوح (وصل كله أو انسكّر). حدّث الصفحة.";
    case "bad_date":
      return "يوم الشراء لازم يكون اليوم أو قبل (لحد شهرين)";
    case "price_required":
      return "اكتب سعر كل مادة";
    case "duplicate_material":
      return "نفس المادة مكررة";
    default:
      return fallback;
  }
}

const NOT_PURCHASING = "هالشي لحساب المشتريات بس";

/** المشتريات بيسجّل شو اشترى، وأمين المستودع بيوصله إشعار يستلم. */
export async function recordPurchaseAction(
  input: PurchaseInput,
  submitKey?: string,
): Promise<PurchaseResult> {
  return once(submitKey, "recordPurchaseAction", () => recordPurchaseActionOnce(input));
}

async function recordPurchaseActionOnce(input: PurchaseInput): Promise<PurchaseResult> {
  const staff = await requireStaff();
  if (!canPurchase(staff)) return fail(NOT_PURCHASING);
  const parsed = purchaseSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "في معلومة ناقصة");
  const p = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_purchase", {
    p_lines: p.lines.map((l) => ({
      material_id: l.materialId,
      unit_id: l.unitId,
      qty: l.qty,
      unit_price: l.unitPrice,
    })) as Json,
    p_bought_on: p.boughtOn,
    p_note: p.note || undefined,
  });
  if (error) {
    console.error("recordPurchase", error);
    return fail(errorMessage(error, "ما انحفظ الشراء. جرب كمان مرة."));
  }
  await notifyPurchasing(
    {
      title: "مشتريات جاية للمستودع",
      body: `${staff.fullName} اشترى ${p.lines.length === 1 ? "مادة وحدة" : `${p.lines.length} مواد`}. استلم لما توصل.`,
      url: "/factory/raw/move",
      tag: `purchase-${data}`,
    },
    { audiences: ["factory_store"], except: staff.id },
  );
  refresh();
  return { status: "done", id: data };
}

export async function cancelPurchaseOrderAction(orderId: string, reason: string): Promise<PurchaseResult> {
  if (!canPurchase(await requireStaff())) return fail(NOT_PURCHASING);
  if (!id.safeParse(orderId).success) return fail("الشراء مش موجود");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_purchase_order", { p_id: orderId, p_reason: reason.trim() });
  if (error) return fail(errorMessage(error, "ما انلغى. جرب كمان مرة."));
  refresh();
  return { status: "done" };
}

export async function closePurchaseOrderAction(orderId: string, reason: string): Promise<PurchaseResult> {
  if (!canPurchase(await requireStaff())) return fail(NOT_PURCHASING);
  if (!id.safeParse(orderId).success) return fail("الشراء مش موجود");
  const parsed = reasonSchema.safeParse(reason);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "اكتب السبب");
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_purchase_order", { p_id: orderId, p_reason: parsed.data });
  if (error) return fail(errorMessage(error, "ما انسكّر. جرب كمان مرة."));
  refresh();
  return { status: "done" };
}
