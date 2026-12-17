import { connection } from "next/server";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import { NotForYou } from "@/features/orders/components/OrderBits";
import { FactoryRawDispatch } from "@/features/raw/components/RawRequests";
import { packAmount } from "@/features/raw/logic";
import { listRawRequests } from "@/features/raw/queries";
import Link from "next/link";
import { countDay, formatDateTime } from "@/lib/time";

// طلبات المواد الخام من الفروع: أمين المستودع بيطلّع، وبينخصم من ستوك المواد (2 ديسمبر)
export default function FactoryRawRequestsPage() {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Requests />
    </Suspense>
  );
}

async function Requests() {
  const staff = await requireStaff();
  if (staff.location?.kind !== "factory" || !staff.roles.includes("storekeeper")) {
    return <NotForYou title="طلبات المواد الخام" text="هالشاشة لأمين المستودع بالمصنع." />;
  }
  await connection();
  const requests = await listRawRequests({ limit: 30 });
  const open = requests.filter((r) => r.status === "sent").reverse();
  const done = requests.filter((r) => r.status === "dispatched").slice(0, 10);
  return (
    <StaffScreen>
      <ScreenHeader title="طلبات المواد الخام" subtitle="من الفروع" backHref="/" />
      {open.length === 0 && <p className="text-sm text-muted">ما في طلبات جديدة.</p>}
      <ul className="flex flex-col gap-3">
        {open.map((r) => (
          <li
            key={r.id}
            aria-label={`طلب مواد فرع ${r.branchName}`}
            className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[17px] font-bold">فرع {r.branchName}</span>
              <span className="text-sm text-muted">{formatDateTime(new Date(r.requestedAt))}</span>
            </div>
            <span className="text-sm text-muted">
              طلبها {r.requestedBy}
              {r.note ? ` · ${r.note}` : ""}
            </span>
            <FactoryRawDispatch request={r} />
          </li>
        ))}
      </ul>
      {done.length > 0 && (
        <>
          <h2 className="text-[15px] font-semibold text-muted">طلعت</h2>
          <ul className="flex flex-col gap-2">
            {done.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-surface p-3 text-sm">
                <span className="font-semibold">فرع {r.branchName}</span> ·{" "}
                {r.lines
                  .map((l) => `${l.materialName} ${packAmount(l.sent ?? 0, l.baseUnit, l.orderUnit)}`)
                  .join("، ")}
                <span className="mt-1 flex items-center justify-between gap-2 text-muted">
                  {formatDateTime(new Date(r.closedAt ?? r.requestedAt))}
                  <Link
                    href={`/factory/sheets?date=${countDay(new Date(r.closedAt ?? r.requestedAt))}&raw=${r.id}`}
                    className="flex h-10 items-center font-semibold text-ink underline"
                  >
                    ورقة الإخراج
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </StaffScreen>
  );
}
