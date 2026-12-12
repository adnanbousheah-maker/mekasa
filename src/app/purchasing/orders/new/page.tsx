import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { canPurchase, requirePurchasing } from "@/features/auth/session";
import { NotForYou } from "@/features/orders/components/OrderBits";
import { PurchaseForm, type PurchaseDraftLine } from "@/features/purchasing/components/PurchaseForm";
import { suggestOrder } from "@/features/purchasing/logic";
import { purchaseMaterials } from "@/features/purchasing/queries";
import { businessDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const UUID = /^[0-9a-f-]{36}$/i;

// سجّل شراء: فاضي، أو من النواقص (?m=) بالكمية المقترحة
export default function NewPurchasePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <NewPurchase searchParams={searchParams} />
    </Suspense>
  );
}

async function NewPurchase({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const staff = await requirePurchasing();
  if (!canPurchase(staff)) return <NotForYou title="سجّل شراء" text="تسجيل الشراء للمشتريات." />;
  const picked = typeof params.m === "string" ? params.m.split(",").filter((id) => UUID.test(id)) : [];
  const materials = await purchaseMaterials();
  const byId = new Map(materials.map((m) => [m.id, m]));
  const lines: PurchaseDraftLine[] = picked.flatMap((id) => {
    const m = byId.get(id);
    if (!m) return [];
    const s = suggestOrder(m, m.packs);
    const pack = [...m.packs].sort((a, b) => b.factor - a.factor)[0];
    return [{ materialId: id, unitId: s?.unitId ?? pack?.id ?? null, qty: s?.qty ?? 1 }];
  });

  return (
    <StaffScreen>
      <ScreenHeader title="سجّل شراء" subtitle="شو اشتريت وبقديش" backHref="/purchasing" />
      <PurchaseForm
        key={new Date().toISOString()}
        materials={materials}
        today={businessDate(new Date())}
        initial={lines}
      />
    </StaffScreen>
  );
}
