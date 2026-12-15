import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { recordHeartbeat } from "@/features/reminders/heartbeat";
import { runReminders } from "@/features/reminders/run";
import { createAdminClient } from "@/lib/supabase/admin";
import { cronSecret } from "@/lib/server-env";

// pg_cron بيبعت POST كل دقيقة مع Authorization: Bearer CRON_SECRET (`?all=1` = كل الفحوصات هلق)
export async function POST(request: NextRequest) {
  const secret = cronSecret();
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (
    !secret ||
    given.length !== secret.length ||
    !timingSafeEqual(Buffer.from(given), Buffer.from(secret))
  ) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const all = request.nextUrl.searchParams.get("all") === "1";
    const now = new Date();
    const result = await runReminders(now, { all });
    // النبضة بعد ما التذكيرات تخلص صح؛ فشلها ما بيوقّف الجواب
    await recordHeartbeat(createAdminClient(), now).catch((error) => console.error("cron heartbeat", error));
    return NextResponse.json(result);
  } catch (error) {
    console.error("cron reminders", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
