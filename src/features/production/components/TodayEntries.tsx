import { VoidButton } from "@/features/voids/components/VoidButton";
import { formatClock } from "@/lib/time";
import { formatQuantity } from "@/lib/units";

/** الإلغاء من أمين المستودع لتسجيله هو بس، خلال ربع ساعة (نفس void_production). */
const PRODUCTION_VOID_MINUTES = 15;

interface Entry {
  id: string;
  recorded_at: string;
  recorded_by: string;
  voided: boolean;
  production_lines: { product_id: string; qty_pieces: number | null }[];
}

/** تسجيلات إنتاج اليوم، مع "الغِ" لتسجيلك خلال ربع ساعة (مثلاً سجّلته مرتين بالغلط). */
export function TodayEntries({
  entries,
  products,
  staffId,
  now,
}: {
  entries: Entry[];
  products: { id: string; nameEn: string; piecesPerCake: number | null }[];
  staffId: string;
  now: number;
}) {
  if (entries.length === 0) return null;
  const byId = new Map(products.map((p) => [p.id, p]));
  return (
    <section aria-label="تسجيلات اليوم" className="flex flex-col gap-2">
      <h2 className="text-[15px] font-semibold">تسجيلات اليوم</h2>
      {entries.map((e) => {
        const canVoid =
          !e.voided &&
          e.recorded_by === staffId &&
          now - new Date(e.recorded_at).getTime() <= PRODUCTION_VOID_MINUTES * 60_000;
        return (
          <div
            key={e.id}
            className={`flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3 ${e.voided ? "opacity-60" : ""}`}
          >
            <div className="flex items-center justify-between gap-2">
              <strong className="text-[15px]">الساعة {formatClock(new Date(e.recorded_at))}</strong>
              {e.voided && (
                <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-sm font-semibold text-danger-text">
                  ملغي
                </span>
              )}
            </div>
            <ul className={`text-sm text-muted ${e.voided ? "line-through" : ""}`}>
              {e.production_lines.map((l) => {
                const p = byId.get(l.product_id);
                return (
                  <li key={l.product_id}>
                    <span dir="auto">{p?.nameEn ?? "؟"}</span>:{" "}
                    {formatQuantity(l.qty_pieces ?? 0, p?.piecesPerCake ?? null)}
                  </li>
                );
              })}
            </ul>
            {canVoid && (
              <VoidButton
                kind="production"
                id={e.id}
                label="الغِ هالتسجيل"
                title="إلغاء تسجيل الإنتاج"
                explanation="إذا سجّلته بالغلط أو مرتين، الغيه. الكميات بتنشال من المصنع، والتسجيل بيضل بالسجل كملغي."
                needsReason={false}
              />
            )}
          </div>
        );
      })}
    </section>
  );
}
