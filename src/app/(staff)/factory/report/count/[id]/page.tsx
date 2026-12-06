import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import { businessDate, formatClock, formatLongDate } from "@/lib/time";
import { CountLinesTable } from "@/features/reports/components/CountLinesTable";
import type { BreakdownLine } from "@/features/reports/queries";

type Params = Promise<{ id: string }>;
const UUID = /^[0-9a-f-]{36}$/i;

// جرد مصنع واحد لمسؤول المصنع: نفس جدول الإدارة (الجرد قبل، دخل، طلع، تالف، المتوقع، العد، الفرق)، بعد الجرد مش وقته
export default function FactoryCountPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <FactoryCount params={params} />
    </Suspense>
  );
}

async function FactoryCount({ params }: { params: Params }) {
  const { id } = await params;
  const staff = await requireStaff();
  if (!staff.roles.includes("factory_manager") || staff.location?.kind !== "factory" || !UUID.test(id)) {
    redirect("/");
  }
  const supabase = await createClient();
  const [{ data: count }, { data: lines }, { data: products }] = await Promise.all([
    supabase
      .from("stock_counts")
      .select("id, started_at, location_id, is_opening, scope")
      .eq("id", id)
      .eq("location_id", staff.location.id)
      .maybeSingle(),
    supabase.rpc("count_breakdown", { p_count_id: id }),
    supabase.from("v_products").select("id, name_en, sort_order"),
  ]);
  if (!count) redirect("/factory/report");
  const batchIds = [...new Set((lines ?? []).flatMap((l) => (l.batch_id ? [l.batch_id] : [])))];
  const { data: batches } = batchIds.length
    ? await supabase.from("batches").select("id, production_date, is_frozen, day_number").in("id", batchIds)
    : { data: [] };
  const productOf = new Map((products ?? []).map((p) => [p.id!, p]));
  const batchOf = new Map((batches ?? []).map((b) => [b.id, b]));
  // نفس جدول الإدارة (6 ديسمبر، طلب صاحب المشروع)، قراءة بس
  const rows: BreakdownLine[] = (lines ?? [])
    .map((l) => ({ l, p: productOf.get(l.product_id), b: l.batch_id ? batchOf.get(l.batch_id) : undefined }))
    .sort(
      (x, y) =>
        (x.p?.sort_order ?? 0) - (y.p?.sort_order ?? 0) ||
        (x.b?.production_date ?? "").localeCompare(y.b?.production_date ?? ""),
    )
    .map(({ l, p, b }) => ({
      lineId: l.line_id,
      productId: l.product_id,
      productName: `${p?.name_en ?? ""}${b?.is_frozen ? " ❄" : ""}`,
      dayNumber: b?.day_number ?? null,
      piecesPerCake: l.pieces_per_cake,
      wholeCakes: l.whole_cakes,
      loosePieces: l.loose_pieces,
      counted: l.counted_qty,
      prev: l.prev_qty,
      in: l.in_qty,
      out: l.out_qty,
      waste: l.waste_qty,
      other: l.other_qty,
      adjustment: l.adjustment_qty,
      expected: l.expected_qty,
      ocr: { wholeCakes: null, loosePieces: null, wholeConfidence: null, piecesConfidence: null },
    }));

  return (
    <StaffScreen>
      <ScreenHeader
        title={`جرد ${count.scope === "sauce" ? "الصوصات" : "المصنع"}`}
        subtitle={`${formatLongDate(businessDate(new Date(count.started_at)))} · ${formatClock(new Date(count.started_at))}${count.is_opening ? " · أول جرد" : ""}`}
        backHref="/factory/report"
      />
      <p className="text-sm text-muted">
        المتوقع = الجرد اللي قبله + الإنتاج − اللي طلع − التالف. الفرق = العد − المتوقع: + يعني زيادة (العد
        أكثر من المتوقع، والسطر بالأحمر)، و− يعني ناقص. اسحب الجدول لتشوف كل الأعمدة.
      </p>
      {rows.length === 0 ? (
        <p className="text-muted">ما في أسطر بهالجرد.</p>
      ) : (
        <CountLinesTable lines={rows} isOpening={count.is_opening} isFactory canEdit={false} />
      )}
    </StaffScreen>
  );
}
