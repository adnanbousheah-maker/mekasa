import { connection } from "next/server";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import { NotForYou } from "@/features/orders/components/OrderBits";
import { FactoryRawDispatch } from "@/features/raw/components/RawRequests";
import { packAmount } from "@/features/raw/logic";
import { listRawRequests, type RawRequestDoc } from "@/features/raw/queries";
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
  const isAdmin = staff.roles.includes("admin");
  if (!isAdmin && (staff.location?.kind !== "factory" || !staff.roles.includes("storekeeper"))) {
    return <NotForYou title="طلبات المواد الخام" text="هالشاشة لأمين المستودع بالمصنع." />;
  }
  await connection();
  const requests = await listRawRequests({ limit: 30 });
  const open = requests.filter((r) => r.status === "sent").reverse();
  const done = requests.filter((r) => r.status === "dispatched").slice(0, 15);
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
              <li
                key={r.id}
                id={`raw-${r.id}`}
                aria-label={`طلعت لفرع ${r.branchName}`}
                className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-3 text-sm"
              >
                <span>
                  <span className="font-semibold">فرع {r.branchName}</span> ·{" "}
                  {r.lines
                    .map((l) => `${l.materialName} ${packAmount(l.sent ?? 0, l.baseUnit, l.orderUnit)}`)
                    .join("، ")}
                </span>
                <ReceiptState request={r} />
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

/** الاستلام بالفرع (20 ديسمبر): وصل كامل، أو الفرق بالأحمر، أو لسا بالطريق. */
function ReceiptState({ request: r }: { request: RawRequestDoc }) {
  if (!r.receiptTracked && !r.receivedAt) return null;
  if (!r.receivedAt) {
    return <span className="font-semibold text-info-text">لسا ما انستلم بالفرع</span>;
  }
  const diffs = r.lines.filter((l) => l.received !== null && l.received !== (l.sent ?? 0));
  if (diffs.length === 0) {
    return (
      <span className="font-semibold text-ok-text">
        ✓ وصل كامل · استلمه {r.receivedBy} {formatDateTime(new Date(r.receivedAt))}
      </span>
    );
  }
  return (
    <span className="rounded-lg bg-danger-soft px-2 py-1 font-semibold text-danger-text">
      فرق بالاستلام:{" "}
      {diffs
        .map(
          (l) =>
            `${l.materialName} طلع ${packAmount(l.sent ?? 0, l.baseUnit, l.orderUnit)} ووصل ${packAmount(l.received ?? 0, l.baseUnit, l.orderUnit)}`,
        )
        .join("، ")}{" "}
      · استلمه {r.receivedBy}
    </span>
  );
}
