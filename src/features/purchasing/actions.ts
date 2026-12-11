"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import {
  purchaseOrderSchema,
  purchaseRequestSchema,
  reasonSchema,
  type PurchaseOrderInput,
  type PurchaseRequestInput,
} from "./logic";
import { notifyPurchasing } from "./notify";

export type PurchaseResult = { status: "error"; message: string } | { status: "done"; id?: string };

const fail = (message: string): PurchaseResult => ({ status: "error", message });
const id = z.uuid();

type DbError = { code?: string; hint?: string | null; message: string };

function errorMessage(error: DbError, fallback: string): string {
  if (error.code === "42501") return "هاد الشي مش من صلاحياتك";
  switch (error.hint) {
    case "not_waiting":
      return "الطلب انرد عليه قبل. حدّث الصفحة.";
    case "reason_required":
      return "اكتب السبب (3 أحرف على الأقل)";
    case "not_draft":
      return "الأمر انبعت، ما بينعدّل. حدّث الصفحة.";
    case "not_cancellable":
      return "وصل شي على هالأمر، فما بينلغى. سكّر الباقي بدل الإلغاء.";
    case "order_not_open":
      return "الأمر مش مفتوح (وصل كله أو انسكّر). حدّث الصفحة.";
    case "supplier_required":
      return "اختار المورد";
    case "bad_date":
      return "يوم الوصول مش منطقي";
    default:
      return fallback;
  }
}

// ─── أمين المستودع ──────────────────────────────────────────────────
export async function createPurchaseRequestAction(input: PurchaseRequestInput): Promise<PurchaseResult> {
  const staff = await requireStaff();
  const parsed = purchaseRequestSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "في معلومة ناقصة");
  const r = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_purchase_request", {
    p_lines: r.lines.map((l) => ({
      material_id: l.materialId,
      unit_id: l.unitId,
      qty: l.qty,
      urgent: l.urgent,
      note: l.note || null,
    })) as Json,
    p_note: r.note || undefined,
  });
  if (error) {
    console.error("createPurchaseRequest", error);
    return fail(errorMessage(error, "ما انبعت الطلب. جرب كمان مرة."));
  }
  const urgent = r.lines.some((l) => l.urgent);
  await notifyPurchasing(
    {
      title: urgent ? "⚠️ طلب شراء عاجل من المستودع" : "طلب شراء من المستودع",
      body: `${staff.fullName} طلب ${r.lines.length === 1 ? "مادة وحدة" : `${r.lines.length} مواد`}${r.note ? ` · ${r.note}` : ""}`,
      url: `/purchasing/requests/${data}`,
      tag: `purchase-request-${data}`,
    },
    { audiences: ["purchasing"], except: staff.id },
  );
  refresh();
  return { status: "done", id: data };
}

export async function cancelPurchaseRequestAction(requestId: string): Promise<PurchaseResult> {
  await requireStaff();
  if (!id.safeParse(requestId).success) return fail("الطلب مش موجود");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_purchase_request", { p_request_id: requestId });
  if (error) return fail(errorMessage(error, "ما انلغى الطلب. جرب كمان مرة."));
  refresh();
  return { status: "done" };
}

// ─── المشتريات: الرد على الطلب ──────────────────────────────────────
async function requesterOf(requestId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("purchase_requests")
    .select("requested_by")
    .eq("id", requestId)
    .maybeSingle();
  return data?.requested_by ?? null;
}

export async function markPurchaseRequestSeenAction(requestId: string): Promise<PurchaseResult> {
  const staff = await requireStaff();
  if (!id.safeParse(requestId).success) return fail("الطلب مش موجود");
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_purchase_request_seen", { p_request_id: requestId });
  if (error) return fail(errorMessage(error, "ما انحفظ. جرب كمان مرة."));
  await notifyPurchasing(
    {
      title: "المشتريات شاف طلبك",
      body: `${staff.fullName} شاف طلب الشراء`,
      url: "/factory/raw/purchase",
      tag: `purchase-seen-${requestId}`,
    },
    { staffIds: [await requesterOf(requestId)], except: staff.id },
  );
  refresh();
  return { status: "done" };
}

export async function declinePurchaseRequestAction(requestId: string, note: string): Promise<PurchaseResult> {
  const staff = await requireStaff();
  if (!id.safeParse(requestId).success) return fail("الطلب مش موجود");
  const reason = reasonSchema.safeParse(note);
  if (!reason.success) return fail(reason.error.issues[0]?.message ?? "اكتب السبب");
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_purchase_request", {
    p_request_id: requestId,
    p_note: reason.data,
  });
  if (error) return fail(errorMessage(error, "ما انحفظ. جرب كمان مرة."));
  await notifyPurchasing(
    {
      title: "طلب الشراء انرفض",
      body: `${staff.fullName}: ${reason.data}`,
      url: "/factory/raw/purchase",
      tag: `purchase-declined-${requestId}`,
    },
    { staffIds: [await requesterOf(requestId)], except: staff.id },
  );
  refresh();
  return { status: "done" };
}

// ─── أمر الشراء ─────────────────────────────────────────────────────
export async function savePurchaseOrderAction(input: PurchaseOrderInput): Promise<PurchaseResult> {
  await requireStaff();
  const parsed = purchaseOrderSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "في معلومة ناقصة");
  const o = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_purchase_order", {
    p_id: o.id as string,
    p_supplier_name: o.supplierName,
    p_expected_on: o.expectedOn as string,
    p_lines: o.lines.map((l) => ({
      material_id: l.materialId,
      unit_id: l.unitId,
      qty: l.qty,
      request_line_id: l.requestLineId ?? null,
    })) as Json,
    p_note: o.note || undefined,
  });
  if (error) {
    console.error("savePurchaseOrder", error);
    return fail(errorMessage(error, "ما انحفظ الأمر. جرب كمان مرة."));
  }
  refresh();
  return { status: "done", id: data };
}

export async function sendPurchaseOrderAction(orderId: string): Promise<PurchaseResult> {
  const staff = await requireStaff();
  if (!id.safeParse(orderId).success) return fail("الأمر مش موجود");
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_purchase_order", { p_id: orderId });
  if (error) return fail(errorMessage(error, "ما انبعت الأمر. جرب كمان مرة."));
  const { data: order } = await supabase
    .from("purchase_orders")
    .select(
      "number, supplier_name, expected_on, purchase_order_lines(request_line:purchase_request_lines(request:purchase_requests(requested_by)))",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (order) {
    const requesters = order.purchase_order_lines.map((l) => l.request_line?.request.requested_by);
    await notifyPurchasing(
      {
        title: `أمر شراء جاي: ${order.number}`,
        body: `من ${order.supplier_name}${order.expected_on ? ` · بيوصل ${order.expected_on}` : ""} · ${order.purchase_order_lines.length === 1 ? "مادة وحدة" : `${order.purchase_order_lines.length} مواد`}`,
        url: "/factory/raw/move",
        tag: `purchase-order-${orderId}`,
      },
      { staffIds: requesters, audiences: ["factory_store"], except: staff.id },
    );
  }
  refresh();
  return { status: "done" };
}

export async function cancelPurchaseOrderAction(orderId: string, reason: string): Promise<PurchaseResult> {
  await requireStaff();
  if (!id.safeParse(orderId).success) return fail("الأمر مش موجود");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_purchase_order", { p_id: orderId, p_reason: reason.trim() });
  if (error) return fail(errorMessage(error, "ما انلغى الأمر. جرب كمان مرة."));
  refresh();
  return { status: "done" };
}

export async function closePurchaseOrderAction(orderId: string, reason: string): Promise<PurchaseResult> {
  await requireStaff();
  if (!id.safeParse(orderId).success) return fail("الأمر مش موجود");
  const parsed = reasonSchema.safeParse(reason);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "اكتب السبب");
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_purchase_order", { p_id: orderId, p_reason: parsed.data });
  if (error) return fail(errorMessage(error, "ما انسكّر الأمر. جرب كمان مرة."));
  refresh();
  return { status: "done" };
}
