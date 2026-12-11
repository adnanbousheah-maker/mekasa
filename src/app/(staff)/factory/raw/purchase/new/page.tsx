import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import { NotForYou } from "@/features/orders/components/OrderBits";
import { PurchaseRequestForm } from "@/features/purchasing/components/PurchaseRequestForm";
import { purchaseMaterials } from "@/features/purchasing/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// أمين المستودع بيطلب شراء: "هدول خلصوا أو قرّبوا، بدي ياهم" (11 ديسمبر)
export default function NewPurchaseRequestPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <NewPurchaseRequest searchParams={searchParams} />
    </Suspense>
  );
}

async function NewPurchaseRequest({ searchParams }: { searchParams: SearchParams }) {
  await searchParams;
  const staff = await requireStaff();
  if (staff.location?.kind !== "factory" || !staff.roles.includes("storekeeper")) {
    return <NotForYou title="اطلب شراء" text="طلبات الشراء لأمين المستودع." />;
  }
  const materials = await purchaseMaterials();
  return (
    <StaffScreen>
      <ScreenHeader title="اطلب شراء" subtitle="اختار المواد والكمية، وبتوصل للمشتريات" backHref="/factory/raw/purchase" />
      <PurchaseRequestForm key={new Date().toISOString()} materials={materials} />
    </StaffScreen>
  );
}
