import { RequestLetters } from "@/features/orders/components/RequestLetters";
import { RequestShortages } from "@/features/orders/components/RequestShortages";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import {
  REQUEST_STATUS_LABELS,
  STATUS_TONES,
  NotForYou,
  dayLabel,
} from "@/features/orders/components/OrderBits";
import { docAmount } from "@/features/orders/differences";
import { editMinutesLeft, linesSummary } from "@/features/orders/logic";
import {
  destinationsFrom,
  loadDocuments,
  type DispatchDoc,
  type RequestDoc,
} from "@/features/orders/queries";
import { formatClock } from "@/lib/time";
import { unitOf } from "@/lib/units";
import { ProductName } from "@/components/ui/ProductName";
import { ReceiveRemainder } from "@/features/orders/components/ReceiveRemainder";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// design/branch/Orders: طلبت مقابل طلع، والحالات
export default function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

type Entry =
  // الطلب ممكن يطلع على أكثر من دفعة، وكل دفعة إلها استلام لحالها (2 ديسمبر)
  | { kind: "request"; at: string; request: RequestDoc; dispatches: DispatchDoc[] }
  | { kind: "incoming"; at: string; dispatch: DispatchDoc }
  | { kind: "outgoing"; at: string; dispatch: DispatchDoc };

async function Orders({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const staff = await requireStaff();
  if (staff.location?.kind !== "branch") return <NotForYou title="طلبياتي" text="هالشاشة لموظفين الفروع." />;
  await connection();
  const now = new Date();
  const branchId = staff.location.id;

  const [{ requests, dispatches: incoming }, { dispatches: outgoing }, destinations] = await Promise.all([
    loadDocuments({
      requests: { requestingLocationId: branchId },
      dispatches: { toLocationId: branchId },
      sinceDays: 21,
    }),
    loadDocuments({ dispatches: { fromLocationId: branchId }, sinceDays: 21 }),
    destinationsFrom(staff.location),
  ]);

  // حسب الوجهات المفعّلة بالإعدادات
  const toBranch = destinations.some((d) => d.kind === "branch");
  const toFactory = destinations.some((d) => d.kind === "returns_bin");
  const transferLabel =
    toBranch && toFactory ? "تحويل لفرع ثاني أو إرجاع للمصنع" : toBranch ? "تحويل لفرع ثاني" : "إرجاع للمصنع";

  // طلب انعدّل: القديم (الملغي) ما بيبين، بيبين الجديد بس
  const replaced = new Set(requests.flatMap((r) => (r.replacesRequestId ? [r.replacesRequestId] : [])));
  const entries: Entry[] = [
    ...requests
      .filter((r) => !replaced.has(r.id))
      .map((r) => ({
        kind: "request" as const,
        at: r.requestedAt,
        request: r,
        dispatches: incoming
          .filter((d) => d.requestId === r.id && d.status !== "cancelled")
          .sort((a, b) => a.dispatchedAt.localeCompare(b.dispatchedAt)),
      })),
    ...incoming
      .filter((d) => !d.requestId)
      .map((d) => ({ kind: "incoming" as const, at: d.dispatchedAt, dispatch: d })),
    ...outgoing.map((d) => ({ kind: "outgoing" as const, at: d.dispatchedAt, dispatch: d })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const sent = (d: DispatchDoc) => linesSummary(d.lines, d.isPackaging);
  const receivedDiff = (d: DispatchDoc) => {
    const diff = d.lines.reduce((s, l) => s + ((l.received?.qtyPieces ?? l.qtyPieces) - l.qtyPieces), 0);
    if (diff === 0) return null;
    return diff < 0 ? "وصلت ناقصة" : "وصلت زايدة";
  };

  return (
    <StaffScreen>
      <ScreenHeader title="طلبياتي" />
      {(params.sent === "1" || params.sent === "packaging") && (
        <div
          role="status"
          className="rounded-xl border border-ok bg-ok-soft px-4 py-3 text-[15px] font-semibold text-ok-text"
        >
          {params.sent === "packaging" ? "انبعت طلبك لمستودع التغليف" : "انبعت طلبك للمصنع"}
        </div>
      )}
      {params.edited === "1" && (
        <div
          role="status"
          className="rounded-xl border border-ok bg-ok-soft px-4 py-3 text-[15px] font-semibold text-ok-text"
        >
          انعدّل طلبك
        </div>
      )}
      {params.received === "1" && (
        <div
          role="status"
          className="rounded-xl border border-ok bg-ok-soft px-4 py-3 text-[15px] font-semibold text-ok-text"
        >
          انسجل الاستلام
        </div>
      )}
      {destinations.length > 0 && (
        <Link
          href="/transfer"
          className="flex min-h-14 items-center justify-center rounded-[14px] border-2 border-ink bg-surface px-3 text-base font-semibold"
        >
          {transferLabel}
        </Link>
      )}
      {entries.length === 0 && (
        <p className="rounded-2xl border border-line bg-surface p-5 text-muted">ما في طلبيات لسا.</p>
      )}
      <ul className="flex flex-col gap-3">
        {entries.map((e) => {
          if (e.kind === "request") {
            const { request: r, dispatches: ds } = e;
            return (
              <li key={r.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[17px] font-bold">
                    {r.isPackaging ? "طلب تغليف" : "طلبية"} {dayLabel(r.requestedAt, now)}
                  </span>
                  <span
                    className={`rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONES[r.status]}`}
                  >
                    {REQUEST_STATUS_LABELS[r.status]}
                  </span>
                </div>
                {ds.length > 0 ? (
                  <>
                    <div className="flex flex-col rounded-xl bg-quiet p-2.5 text-sm">
                      <span className="text-muted">طلبت</span>
                      <span className="font-semibold">{linesSummary(r.lines, r.isPackaging)}</span>
                    </div>
                    {ds.map((d, i) => (
                      <div key={d.id} className="flex flex-col gap-2">
                        <div className="flex flex-col rounded-xl bg-info-soft p-2.5 text-sm">
                          <span className="text-info-text">
                            {ds.length > 1 ? `الدفعة ${i + 1} · ` : ""}طلع{" "}
                            {formatClock(new Date(d.dispatchedAt))}
                            {d.status === "received" ? " · مستلم" : " · بالطريق"}
                          </span>
                          <span className="font-semibold">{sent(d)}</span>
                        </div>
                        {d.status === "received" && receivedDiff(d) && (
                          <>
                            <span className="text-sm font-semibold text-danger-text">{receivedDiff(d)}</span>
                            <ReceiptDiff dispatch={d} now={now} />
                          </>
                        )}
                        {d.status === "in_transit" && (
                          <Link
                            href={`/receive/${d.id}`}
                            className="flex h-12 items-center justify-center rounded-xl bg-ink font-semibold text-white"
                          >
                            {ds.length > 1 ? `استلم الدفعة ${i + 1}` : "استلم الطلبية"}
                          </Link>
                        )}
                      </div>
                    ))}
                    <RequestShortages request={r} dispatches={ds} open={isRecent(r.requestedAt, now)} />
                  </>
                ) : (
                  <span className="text-sm text-muted">
                    {linesSummary(r.lines, r.isPackaging)} · {formatClock(new Date(r.requestedAt))}
                  </span>
                )}
                <RequestLetters letters={r.letters} />
                <RequestButtons request={r} now={now} />
              </li>
            );
          }
          const d = e.dispatch;
          const title =
            e.kind === "incoming"
              ? d.kind === "transfer"
                ? `تحويل من ${d.fromName} · ${dayLabel(d.dispatchedAt, now)}`
                : `من ${d.fromName} بدون طلب · ${dayLabel(d.dispatchedAt, now)}`
              : d.kind === "return"
                ? `إرجاع للمصنع · ${dayLabel(d.dispatchedAt, now)}`
                : `تحويل لـ ${d.toName} · ${dayLabel(d.dispatchedAt, now)}`;
          const status = d.status === "received" ? "received" : "in_transit";
          return (
            <li key={d.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[17px] font-bold">{title}</span>
                <span
                  className={`rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONES[status]}`}
                >
                  {status === "received" ? "مستلم" : "بالطريق"}
                </span>
              </div>
              <span className="text-sm text-muted">{sent(d)}</span>
              {e.kind === "incoming" && d.status === "received" && receivedDiff(d) && (
                <ReceiptDiff dispatch={d} now={now} />
              )}
              {e.kind === "incoming" && d.status === "in_transit" && (
                <Link
                  href={`/receive/${d.id}`}
                  className="flex h-12 items-center justify-center rounded-xl bg-ink font-semibold text-white"
                >
                  استلم
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </StaffScreen>
  );
}

/** استعراض الطلب دايماً، والتعديل خلال ربع ساعة بس (قبل ما يطلع). */
function RequestButtons({ request: r, now }: { request: RequestDoc; now: Date }) {
  const left =
    r.status === "sent" || r.status === "pending_approval" ? editMinutesLeft(r.requestedAt, now) : 0;
  return (
    <div className="grid grid-cols-2 gap-2">
      <Link
        href={`/orders/${r.id}`}
        className={`flex h-12 items-center justify-center rounded-xl border border-line-strong bg-surface font-semibold ${left > 0 ? "" : "col-span-2"}`}
      >
        استعراض الطلب
      </Link>
      {left > 0 && (
        <Link
          href={`/order/edit/${r.id}`}
          className="flex h-12 items-center justify-center rounded-xl bg-ink font-semibold text-white"
        >
          عدّل (باقي {left} {left === 1 ? "دقيقة" : left === 2 ? "دقيقتين" : "دقايق"})
        </Link>
      )}
    </div>
  );
}

// نواقص آخر يومين مفتوحة لحالها، والأقدم مسكّرة مع عددها
const isRecent = (at: string, now: Date) => now.getTime() - new Date(at).getTime() < 48 * 3600 * 1000;

// "وصل الباقي" مسموح خلال أسبوع من الاستلام (نفس receive_remainder)
const REMAINDER_DAYS = 7;

/**
 * النواقص بعد الاستلام (1 ديسمبر): كل صنف وصل غير اللي طلع، لمسؤول الفرع والموظفين.
 * الناقص إله زر "وصل الباقي" (7 ديسمبر) إذا وصل بعدين.
 */
function ReceiptDiff({ dispatch, now }: { dispatch: DispatchDoc; now: Date }) {
  const amount = (pieces: number, l: DispatchDoc["lines"][number]) =>
    docAmount(pieces, l, dispatch.isPackaging);
  const rows = dispatch.lines.filter((l) => l.received && l.received.qtyPieces !== l.qtyPieces);
  // الإدارة قررت وين راحت (فرع ثاني أو ما طلعت)، فما في "وصل الباقي"
  const decided = (l: DispatchDoc["lines"][number]) =>
    l.received?.resolution === "other_branch" || l.received?.resolution === "not_sent";
  if (rows.length === 0) return null;
  const canAdd =
    !!dispatch.receivedAt &&
    now.getTime() - new Date(dispatch.receivedAt).getTime() < REMAINDER_DAYS * 24 * 3600 * 1000;
  return (
    <table aria-label="النواقص" className="w-full text-sm">
      <thead>
        <tr className="text-muted">
          <th className="pb-1 text-start font-normal">الصنف</th>
          <th className="pb-1 text-center font-normal">طلع</th>
          <th className="pb-1 text-center font-normal">وصل</th>
          <th className="pb-1">
            <span className="sr-only">وصل بعدين</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.lineId} className="border-t border-line">
            <td className="py-1.5 text-start">
              <ProductName name={l.productName} />
            </td>
            <td className="py-1.5 text-center">{amount(l.qtyPieces, l)}</td>
            <td className="py-1.5 text-center font-semibold text-danger-text">
              {amount(l.received!.qtyPieces, l)}
            </td>
            <td className="py-1.5 text-end">
              {canAdd && l.received!.qtyPieces < l.qtyPieces && !decided(l) && (
                <ReceiveRemainder
                  lineId={l.received!.lineId}
                  productName={l.productName}
                  piecesPerCake={l.piecesPerCake}
                  missingPieces={l.qtyPieces - l.received!.qtyPieces}
                  missingLabel={amount(l.qtyPieces - l.received!.qtyPieces, l)}
                  unit={dispatch.isPackaging ? "حبة" : unitOf(l)}
                />
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
