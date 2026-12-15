import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import { CloseRequestButton } from "@/features/orders/components/CloseRequestButton";
import { MarkRequestOutButton } from "@/features/orders/components/MarkRequestOutButton";
import { VoidButton } from "@/features/voids/components/VoidButton";
import { getFeatures } from "@/features/settings/features";
import { NotForYou, RequestLetters, STATUS_TONES } from "@/features/orders/components/OrderBits";
import { linesSummary } from "@/features/orders/logic";
import { loadDocuments, openForDispatch } from "@/features/orders/queries";
import { createClient } from "@/lib/supabase/server";
import { formatQuantity, unitOf } from "@/lib/units";
import { countDay, formatClock, formatDateTime, formatLongDate, requestDay } from "@/lib/time";

// design/factory/FactoryRequests
export default function FactoryRequestsPage() {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Requests />
    </Suspense>
  );
}

async function Requests() {
  const staff = await requireStaff();
  if (
    staff.location?.kind !== "factory" ||
    !(staff.roles.includes("dispatcher") || staff.roles.includes("storekeeper"))
  ) {
    return <NotForYou title="طلبات الفروع" text="هالشاشة لموظفين المصنع." />;
  }
  await connection();
  const factoryId = staff.location.id;
  const supabase = await createClient();
  const [{ requests: loaded }, { dispatches }, { data: settings }, { data: bins }] = await Promise.all([
    loadDocuments({
      requests: { supplyingLocationId: factoryId, statuses: ["sent", "partial"] },
      sinceDays: 14,
    }),
    loadDocuments({ dispatches: { fromLocationId: factoryId, statuses: ["in_transit"] }, sinceDays: 14 }),
    supabase.from("app_settings").select("unreceived_alert_hours").single(),
    supabase.from("locations").select("id").eq("kind", "returns_bin").eq("parent_location_id", factoryId),
  ]);
  const requests = openForDispatch(loaded);
  const returns = bins?.length
    ? (
        await loadDocuments({
          dispatches: { toLocationId: bins[0].id, statuses: ["in_transit"] },
          sinceDays: 14,
        })
      ).dispatches
    : [];
  const alertHours = settings?.unreceived_alert_hours ?? 3;
  const isDispatcher = staff.roles.includes("dispatcher");
  // فترة التجربة: مسؤول المصنع بيعلّم الطلبية إنها طلعت برا النظام (IT بيطفيه)
  const canMarkOut = staff.roles.includes("factory_manager") && (await getFeatures()).requestMarkOut;

  return (
    <StaffScreen>
      <ScreenHeader title="طلبات الفروع" />
      <h2 className="text-[15px] font-semibold text-muted">جديدة · بانتظار الإخراج</h2>
      {requests.length === 0 && <p className="text-sm text-muted">ما في طلبات جديدة.</p>}
      {isDispatcher && requests.length > 1 && (
        <Link
          href="/factory/round"
          className="flex h-14 flex-col items-center justify-center rounded-xl border-2 border-ink bg-surface"
        >
          <span className="font-semibold">توزيع اليوم: طلّع كل الطلبات مع بعض</span>
          <span className="text-[13px] text-muted">القديم بيتوزع على الفروع بالعدل</span>
        </Link>
      )}
      <ul className="flex flex-col gap-3">
        {[...requests]
          .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
          .flatMap((r, i, all) => [
            // فاصل بين الأيام (يوم الطلب بيخلص 5 الصبح)
            ...(i === 0 ||
            requestDay(new Date(all[i - 1]!.requestedAt)) !== requestDay(new Date(r.requestedAt))
              ? [
                  <li key={`day-${r.id}`} role="presentation" className="flex items-center gap-2 pt-1">
                    <span className="text-[15px] font-bold">
                      {formatLongDate(requestDay(new Date(r.requestedAt)))}
                    </span>
                    <span className="h-px flex-1 bg-line" />
                  </li>,
                ]
              : []),
            <li
              key={r.id}
              aria-label={`طلب فرع ${r.fromName}`}
              className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-[17px] font-bold">فرع {r.fromName}</span>
                <span className="text-sm text-muted">{formatDateTime(new Date(r.requestedAt))}</span>
              </div>
              {r.status === "partial" && (
                <span
                  className={`self-start rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONES.partial}`}
                >
                  طلع جزء · الباقي
                </span>
              )}
              {r.status === "partial" && (
                <table aria-label={`نواقص طلب ${r.fromName}`} className="w-full text-sm">
                  <thead>
                    <tr className="text-muted">
                      <th className="pb-1 text-start font-normal">النواقص</th>
                      <th className="pb-1 text-end font-normal">الباقي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.lines.map((l) => (
                      <tr key={l.productId} className="border-t border-line">
                        <td dir="auto" className="py-1.5 text-start">
                          {l.productName}
                        </td>
                        <td className="py-1.5 text-end font-semibold">
                          {l.kind === "sauce"
                            ? `${l.qtyPieces} ${unitOf(l)}`
                            : formatQuantity(l.qtyPieces, l.piecesPerCake, l.unit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <span className="text-sm text-muted">
                {linesSummary(r.lines, r.isPackaging)} · طلبها {r.requestedBy}
              </span>
              <RequestLetters letters={r.letters} />
              {isDispatcher && (
                <Link
                  href={`/factory/dispatch?request=${r.id}`}
                  className="flex h-12 items-center justify-center rounded-xl bg-ink font-semibold text-white"
                >
                  {r.status === "partial" ? "طلّع الباقي" : "ابدأ الإخراج"}
                </Link>
              )}
              {isDispatcher && r.status === "partial" && (
                <CloseRequestButton requestId={r.id} branchName={r.fromName} />
              )}
              {canMarkOut && <MarkRequestOutButton requestId={r.id} branchName={r.fromName} />}
            </li>,
          ])}
      </ul>

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-muted">طلعت · بانتظار الاستلام</h2>
        <Link href="/factory/sheets" className="text-sm font-semibold underline">
          أوراق الإخراج
        </Link>
      </div>
      {dispatches.length === 0 && <p className="text-sm text-muted">ما في شي بالطريق.</p>}
      <ul className="flex flex-col gap-3">
        {dispatches.map((d) => {
          const late = d.hoursInTransit >= alertHours;
          return (
            <li key={d.id} className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between">
                <span className="text-[17px] font-bold">فرع {d.toName}</span>
                <span
                  className={`rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${late ? STATUS_TONES.late : STATUS_TONES.in_transit}`}
                >
                  {late ? `ما انستلم من ${Math.floor(d.hoursInTransit)} ساعة` : "بالطريق"}
                </span>
              </div>
              <span className="text-sm text-muted">
                طلع {formatClock(new Date(d.dispatchedAt))} · {linesSummary(d.lines, d.isPackaging)}
              </span>
              <Link
                href={`/factory/sheets?date=${countDay(new Date(d.dispatchedAt))}&id=${d.id}`}
                className="flex h-12 items-center justify-center rounded-xl border border-line-strong bg-surface font-semibold"
              >
                ورقة الإخراج للسائق
              </Link>
              {staff.roles.includes("factory_manager") && (
                <VoidButton
                  kind="dispatch"
                  id={d.id}
                  label="الغِ الإخراج"
                  title="إلغاء الإخراج"
                  explanation={`إخراج فرع ${d.toName} رح ينلغى: الكميات بترجع للمصنع${d.requestId ? "، والطلب بيرجع لطلبات الفروع" : ""}. استعمله بس إذا البضاعة ما طلعت فعلاً.`}
                  size="large"
                />
              )}
            </li>
          );
        })}
      </ul>

      {returns.length > 0 && (
        <>
          <h2 className="text-[15px] font-semibold text-muted">مرتجعات بالطريق للمصنع</h2>
          <ul className="flex flex-col gap-3">
            {returns.map((d) => (
              <li key={d.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
                <span className="text-[17px] font-bold">من فرع {d.fromName}</span>
                <span className="text-sm text-muted">{linesSummary(d.lines, d.isPackaging)}</span>
                {staff.roles.includes("storekeeper") && (
                  <Link
                    href={`/receive/${d.id}`}
                    className="flex h-12 items-center justify-center rounded-xl bg-ink font-semibold text-white"
                  >
                    استلم المرتجع
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {isDispatcher && (
        <Link
          href="/factory/dispatch"
          className="flex h-12 items-center justify-center rounded-xl border border-dashed border-line-dashed text-[15px] text-muted"
        >
          إخراج بدون طلب
        </Link>
      )}
    </StaffScreen>
  );
}
