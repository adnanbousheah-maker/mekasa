"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/features/auth/session";
import { once } from "@/lib/submission";
import { countErrorMessage } from "@/features/counts/errors";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import { packagingStore } from "./queries";
import { packagingCountSchema, type PackagingCountInput } from "./schemas";

export type PackagingCountResult = { status: "error"; message: string } | { status: "done"; countId: string };

/** جرد مستودع التغليف (كامل: اللي ما انعد صفر). الصلاحية بتنفحص بـ submit_count. */
export async function submitPackagingCountAction(
  input: PackagingCountInput,
  submitKey?: string,
): Promise<PackagingCountResult> {
  return once(submitKey, "submitPackagingCountAction", () => submitPackagingCountActionOnce(input));
}

async function submitPackagingCountActionOnce(input: PackagingCountInput): Promise<PackagingCountResult> {
  await requireStaff();
  const parsed = packagingCountSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "في رقم مش منطقي. راجع الأرقام." };
  const store = await packagingStore();
  if (!store) return { status: "error", message: "ما في مستودع تغليف فعّال" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_count", {
    p_location_id: store.id,
    p_lines: parsed.data.lines.map((l) => ({ product_id: l.productId, loose_pieces: l.qty })) as Json,
    p_started_at: parsed.data.countAtSubmit ? undefined : parsed.data.startedAt,
  });
  if (error) {
    console.error("submitPackagingCount", error);
    return {
      status: "error",
      message: error.code === "42501" ? "ما إلك صلاحية تجرد المستودع" : countErrorMessage(error),
    };
  }
  refresh();
  return { status: "done", countId: data };
}

/** جرد الصوصات بموقع الموظف (الفرع أو المصنع). كامل: اللي ما انعدّ صفر. الصلاحية بتنفحص بـ submit_sauce_count. */
export async function submitSauceCountAction(
  input: PackagingCountInput,
  submitKey?: string,
): Promise<PackagingCountResult> {
  return once(submitKey, "submitSauceCountAction", () => submitSauceCountActionOnce(input));
}

async function submitSauceCountActionOnce(input: PackagingCountInput): Promise<PackagingCountResult> {
  await requireStaff();
  const parsed = packagingCountSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "في رقم مش منطقي. راجع الأرقام." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_sauce_count", {
    p_lines: parsed.data.lines.map((l) => ({ product_id: l.productId, loose_pieces: l.qty })) as Json,
    p_started_at: parsed.data.countAtSubmit ? undefined : parsed.data.startedAt,
  });
  if (error) {
    console.error("submitSauceCount", error);
    return {
      status: "error",
      message: error.code === "42501" ? "ما إلك صلاحية تجرد الصوصات هون" : countErrorMessage(error),
    };
  }
  refresh();
  return { status: "done", countId: data };
}
