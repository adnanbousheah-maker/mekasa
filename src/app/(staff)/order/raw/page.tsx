import { connection } from "next/server";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import { NotForYou } from "@/features/orders/components/OrderBits";
import { BranchRawOrderForm, CancelRawRequest } from "@/features/raw/components/RawRequests";
import { packAmount } from "@/features/raw/logic";
import { branchOrderableMaterials, listRawRequests } from "@/features/raw/queries";
import { formatDateTime } from "@/lib/time";

// الفرع بيطلب مواد خام من المصنع (2 ديسمبر، مثلاً كاكاو هولندي بالكيلو)
type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function RawOrderPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <RawOrder searchParams={searchParams} />
    </Suspense>
  );
}

const RAW_STATUS: Record<string, [string, string]> = {
  sent: ["بانتظار المصنع", "bg-warn-chip text-warn-text"],
  dispatched: ["طلع من المصنع", "bg-ok-soft text-ok-text"],
  cancelled: ["ملغي", "bg-quiet text-muted"],
};

async function RawOrder({ searchParams }: { searchParams: SearchParams }) {
  const { sent } = await searchParams;
  const staff = await requireStaff();
  if (staff.location?.kind !== "branch" || !staff.roles.includes("branch_staff")) {
    return <NotForYou title="طلب مواد خام" text="طلب المواد الخام لموظفين الفروع." />;
  }
  await connection();
  const [materials, requests] = await Promise.all([
    branchOrderableMaterials(),
    listRawRequests({ limit: 10 }),
  ]);
  return (
    <StaffScreen>
      <ScreenHeader title="طلب مواد خام" subtitle="اكتب الكمية اللي بدك ياها من المصنع" />
      {sent === "1" && (
        <p
          role="status"
          className="rounded-xl bg-ok-soft px-3 py-2 text-center text-sm font-semibold text-ok-text"
        >
          انبعت طلبك للمصنع
        </p>
      )}
      {materials.length === 0 ? (
        <p className="text-muted">ما في مواد خام بتنطلب من الفروع هلق.</p>
      ) : (
        <BranchRawOrderForm key={new Date().toISOString()} materials={materials} />
      )}
      <h2 className="text-[15px] font-semibold text-muted">طلباتك</h2>
      {requests.length === 0 && <p className="text-sm text-muted">ما في طلبات لسا.</p>}
      <ul className="flex flex-col gap-2.5">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted">{formatDateTime(new Date(r.requestedAt))}</span>
              <span
                className={`rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${RAW_STATUS[r.status][1]}`}
              >
                {RAW_STATUS[r.status][0]}
              </span>
            </div>
            {r.lines.map((l) => (
              <span key={l.id} className="text-[15px]">
                {l.materialName}: {packAmount(l.qty, l.baseUnit, l.orderUnit)}
                {l.sent !== null && l.sent !== l.qty
                  ? ` · طلع ${packAmount(l.sent, l.baseUnit, l.orderUnit)}`
                  : ""}
              </span>
            ))}
            {r.status === "sent" && <CancelRawRequest id={r.id} />}
          </li>
        ))}
      </ul>
    </StaffScreen>
  );
}
