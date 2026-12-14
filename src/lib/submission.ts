import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

type Result = { status: string; message?: string };

const STILL_SAVING = "هالحفظ لسا شغّال أو انحفظ قبل شوي. استنى دقيقة وشوف إذا انحفظ قبل ما تعيد.";

/**
 * ما في حفظ مرتين: الفورم بيبعت مفتاح ثابت لنفس الشاشة (`useSubmitKey`). إذا النت فصل بعد ما السيرفر
 * حفظ والموظف كبس كمان مرة، منرجّع نفس النتيجة بدل ما نكتب مرة ثانية. الخطأ بيفك المفتاح (بيقدر يصحّح ويعيد).
 * بدون مفتاح (أو مفتاح غلط) بيشتغل عادي.
 */
export async function once<T extends Result>(
  key: string | undefined,
  action: string,
  run: () => Promise<T>,
): Promise<T | { status: "error"; message: string }> {
  if (!key || !z.uuid().safeParse(key).success) return run();
  const supabase = await createClient();
  const { data: claim, error } = await supabase.rpc("claim_submission", { p_key: key, p_action: action });
  if (error) {
    console.error("claimSubmission", error);
    return run();
  }
  const state = claim as { status: "new" | "pending" | "done"; result?: T };
  if (state.status === "done" && state.result) return state.result;
  if (state.status !== "new") return { status: "error", message: STILL_SAVING };

  let result: T;
  try {
    result = await run();
  } catch (e) {
    await supabase.rpc("release_submission", { p_key: key });
    throw e;
  }
  if (result.status !== "done") await supabase.rpc("release_submission", { p_key: key });
  else await supabase.rpc("finish_submission", { p_key: key, p_result: result as unknown as Json });
  return result;
}
