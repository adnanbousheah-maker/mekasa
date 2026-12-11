import Link from "next/link";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import { NotForYou } from "@/features/orders/components/OrderBits";
import { CancelPurchaseRequest } from "@/features/purchasing/components/CancelPurchaseRequest";
import { RequestCard } from "@/features/purchasing/components/RequestCard";
import { listPurchaseRequests } from "@/features/purchasing/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// أمين المستودع: طلبات الشراء للمشتريات وحالتها (11 ديسمبر)
export default function PurchaseRequestsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <PurchaseRequests searchParams={searchParams} />
    </Suspense>
  );
}

async function PurchaseRequests({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const staff = await requireStaff();
  if (staff.location?.kind !== "factory" || !staff.roles.includes("storekeeper")) {
    return <NotForYou title="طلبات الشراء" text="طلبات الشراء لأمين المستودع." />;
  }
  const requests = await listPurchaseRequests({ limit: 40 });
  return (
    <StaffScreen>
      <ScreenHeader title="طلبات الشراء" subtitle="اللي طلبته من المشتريات وشو صار فيه" backHref="/" />
      {params.sent === "1" && (
        <div
          role="status"
          className="rounded-xl border border-ok bg-ok-soft px-4 py-3 text-[15px] font-semibold text-ok-text"
        >
          انبعت الطلب للمشتريات
        </div>
      )}
      <Link
        href="/factory/raw/purchase/new"
        className="flex h-14 items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white"
      >
        + اطلب شراء
      </Link>
      {requests.length === 0 && <p className="text-center text-muted">ما في طلبات شراء لسا.</p>}
      <div className="flex flex-col gap-3">
        {requests.map((r) => (
          <RequestCard
            key={r.id}
            request={r}
            actions={
              r.status === "sent" || r.status === "seen" ? <CancelPurchaseRequest id={r.id} /> : undefined
            }
          />
        ))}
      </div>
    </StaffScreen>
  );
}
