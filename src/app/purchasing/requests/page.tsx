import Link from "next/link";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { ExportButton } from "@/features/admin/components/AdminBits";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requirePurchasing } from "@/features/auth/session";
import { RequestCard } from "@/features/purchasing/components/RequestCard";
import { listPurchaseRequests } from "@/features/purchasing/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// طلبات الشراء من المستودع: المفتوحة أول (العاجل فوق)، أو الكل
export default function RequestsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Requests searchParams={searchParams} />
    </Suspense>
  );
}

async function Requests({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  await requirePurchasing();
  const all = params.all === "1";
  const requests = await listPurchaseRequests({ open: !all });
  const sorted = all
    ? requests
    : [...requests].sort(
        (a, b) => Number(b.urgent) - Number(a.urgent) || b.requestedAt.localeCompare(a.requestedAt),
      );
  return (
    <StaffScreen>
      <ScreenHeader
        title="طلبات المستودع"
        subtitle={all ? "كل الطلبات" : "اللي لسا بدها رد"}
        backHref="/purchasing"
      />
      <div className="self-start">
        <ExportButton href="/purchasing/export/requests" />
      </div>
      <nav aria-label="العرض" className="grid grid-cols-2 gap-2">
        <Link
          href="/purchasing/requests"
          aria-current={!all ? "page" : undefined}
          className={`flex h-11 items-center justify-center rounded-xl text-sm ${!all ? "bg-ink font-semibold text-white" : "border border-line-strong bg-surface"}`}
        >
          المفتوحة
        </Link>
        <Link
          href="/purchasing/requests?all=1"
          aria-current={all ? "page" : undefined}
          className={`flex h-11 items-center justify-center rounded-xl text-sm ${all ? "bg-ink font-semibold text-white" : "border border-line-strong bg-surface"}`}
        >
          الكل
        </Link>
      </nav>
      {sorted.length === 0 && <p className="text-center text-muted">ما في طلبات {all ? "" : "مفتوحة"}.</p>}
      <div className="flex flex-col gap-3">
        {sorted.map((r) => (
          <RequestCard
            key={r.id}
            request={r}
            actions={
              <Link
                href={`/purchasing/requests/${r.id}`}
                className="flex h-12 items-center justify-center rounded-xl border border-line-strong font-semibold"
              >
                افتح الطلب
              </Link>
            }
          />
        ))}
      </div>
    </StaffScreen>
  );
}
