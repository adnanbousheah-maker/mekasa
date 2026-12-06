import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PrintButton } from "@/components/ui/PrintButton";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import { shiftDate } from "@/features/orders/day-summary";
import { DispatchSheet } from "@/features/orders/components/DispatchSheet";
import { NotForYou } from "@/features/orders/components/OrderBits";
import { loadDocuments } from "@/features/orders/queries";
import { orderSheets } from "@/features/orders/sheets";
import { countDay, formatClock, formatLongDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// أوراق الإخراج للسائق: كل إخراج من المصنع لفرع بيوم الطلب (لحد 5 الصبح)، ورقة لكل إخراج
export default function DispatchSheetsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Sheets searchParams={searchParams} />
    </Suspense>
  );
}

async function Sheets({ searchParams }: { searchParams: SearchParams }) {
  const { date: dateParam, id } = await searchParams;
  const staff = await requireStaff();
  if (
    staff.location?.kind !== "factory" ||
    !(staff.roles.includes("dispatcher") || staff.roles.includes("storekeeper"))
  ) {
    return <NotForYou title="أوراق الإخراج" text="هالشاشة لموظفين المصنع." />;
  }
  await connection();
  const factoryId = staff.location.id;
  const today = countDay(new Date());
  const date = typeof dateParam === "string" && ISO.test(dateParam) && dateParam <= today ? dateParam : today;
  const daysBack = Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000) + 2;

  const { dispatches } = await loadDocuments({
    dispatches: { fromLocationId: factoryId, statuses: ["in_transit", "received"] },
    sinceDays: daysBack,
  });
  const ofDay = orderSheets(
    dispatches.filter((d) => d.kind !== "return" && countDay(new Date(d.dispatchedAt)) === date),
  );
  // الحروف بتطلع مع أول إخراج للطلب
  const requestIds = [...new Set(ofDay.flatMap(({ dispatch: d }) => (d.requestId ? [d.requestId] : [])))];
  const { requests } = requestIds.length
    ? await loadDocuments({ requests: { ids: requestIds }, sinceDays: daysBack + 30 })
    : { requests: [] };
  const lettersOf = (d: (typeof dispatches)[number]) => {
    const request = requests.find((r) => r.id === d.requestId);
    if (!request?.letters) return null;
    const first = dispatches
      .filter((x) => x.requestId === d.requestId)
      .sort((a, b) => a.dispatchedAt.localeCompare(b.dispatchedAt))[0];
    return first?.id === d.id ? request.letters : null;
  };
  const only = typeof id === "string" ? ofDay.filter((s) => s.dispatch.id === id) : [];
  const shown = only.length > 0 ? only : ofDay;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 pt-4 pb-6 print:max-w-none print:p-0">
      <div className="flex flex-col gap-3 print:hidden">
        <ScreenHeader title="أوراق الإخراج" subtitle="للسائق: اللي طلع فعلاً لكل فرع" />
        {only.length > 0 ? (
          <Link href={`/factory/sheets?date=${date}`} className="text-[15px] font-semibold underline">
            ← كل أوراق اليوم
          </Link>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <Link
                href={`/factory/sheets?date=${shiftDate(date, -1)}`}
                className="flex h-11 items-center rounded-xl border border-line-strong bg-surface px-3"
              >
                → اليوم اللي قبل
              </Link>
              {date !== today && (
                <Link
                  href={`/factory/sheets?date=${shiftDate(date, 1)}`}
                  className="flex h-11 items-center rounded-xl border border-line-strong bg-surface px-3"
                >
                  اللي بعده ←
                </Link>
              )}
            </div>
            <h2 className="text-lg font-bold">
              {formatLongDate(date)}
              {date === today ? " (اليوم)" : ""} · {ofDay.length}{" "}
              {ofDay.length === 1 ? "ورقة" : ofDay.length === 2 ? "ورقتين" : "أوراق"}
            </h2>
            {ofDay.length > 1 && (
              <nav aria-label="الأوراق" className="flex flex-col gap-2">
                {ofDay.map(({ dispatch: d, trip }) => (
                  <Link
                    key={d.id}
                    href={`/factory/sheets?date=${date}&id=${d.id}`}
                    className="flex h-12 items-center justify-between rounded-xl border border-line bg-surface px-4"
                  >
                    <span className="font-semibold">
                      فرع {d.toName}
                      {trip ? ` · الدفعة ${trip}` : ""}
                    </span>
                    <span className="text-sm text-muted">طلع {formatClock(new Date(d.dispatchedAt))}</span>
                  </Link>
                ))}
              </nav>
            )}
          </>
        )}
        {shown.length > 0 && (
          <PrintButton label={shown.length === 1 ? "اطبع الورقة" : `اطبع الكل (${shown.length})`} />
        )}
      </div>

      {shown.length === 0 ? (
        <p className="text-muted">ما طلع شي للفروع بهاليوم.</p>
      ) : (
        <div className="flex flex-col gap-6 print:gap-0">
          {shown.map(({ dispatch, trip }) => (
            <DispatchSheet key={dispatch.id} dispatch={dispatch} trip={trip} letters={lettersOf(dispatch)} />
          ))}
        </div>
      )}
    </main>
  );
}
