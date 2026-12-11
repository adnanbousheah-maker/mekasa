import Link from "next/link";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { canPurchase, requirePurchasing } from "@/features/auth/session";
import { ShortageList } from "@/features/purchasing/components/ShortageList";
import { isShortage } from "@/features/purchasing/logic";
import { purchaseMaterials } from "@/features/purchasing/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// النواقص: تحت الحد الأدنى أو بيكفي 3 أيام أو أقل، مع اللي بالطريق والمطلوب من المستودع
export default function ShortagesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Shortages searchParams={searchParams} />
    </Suspense>
  );
}

async function Shortages({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const staff = await requirePurchasing();
  const all = params.all === "1";
  const materials = await purchaseMaterials();
  const short = materials.filter((m) => isShortage(m));
  const shown = all ? materials : short;
  return (
    <StaffScreen>
      <ScreenHeader
        title={all ? "كل المواد" : "النواقص"}
        subtitle={all ? `${materials.length} مادة` : "تحت الحد الأدنى أو بيكفي 3 أيام أو أقل"}
        backHref="/purchasing"
      />
      <nav aria-label="العرض" className="grid grid-cols-2 gap-2">
        <Link
          href="/purchasing/shortages"
          aria-current={!all ? "page" : undefined}
          className={`flex h-11 items-center justify-center rounded-xl text-sm ${!all ? "bg-ink font-semibold text-white" : "border border-line-strong bg-surface"}`}
        >
          النواقص ({short.length})
        </Link>
        <Link
          href="/purchasing/shortages?all=1"
          aria-current={all ? "page" : undefined}
          className={`flex h-11 items-center justify-center rounded-xl text-sm ${all ? "bg-ink font-semibold text-white" : "border border-line-strong bg-surface"}`}
        >
          كل المواد
        </Link>
      </nav>
      {shown.length === 0 && <p className="text-center text-muted">ما في نواقص هلا ✓</p>}
      {canPurchase(staff) && shown.length > 0 && (
        <p className="text-[13px] text-muted">علّم على المواد واعمل منهم أمر شراء لمورد واحد.</p>
      )}
      <ShortageList materials={shown} canOrder={canPurchase(staff)} />
    </StaffScreen>
  );
}
