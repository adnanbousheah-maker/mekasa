import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import { NotForYou } from "@/features/orders/components/OrderBits";
import { RawMoveForm } from "@/features/raw/components/RawMoveForm";
import { listRawMaterials } from "@/features/raw/queries";
import { listOptions } from "@/features/lists/queries";
import { usableOptions } from "@/features/lists/types";
import { listPurchaseOrders } from "@/features/purchasing/queries";
import { OPEN_ORDER_STATUSES } from "@/features/purchasing/logic";
import { formatLongDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// design/factory/RawMove
export default function RawMovePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <RawMove searchParams={searchParams} />
    </Suspense>
  );
}

async function RawMove({ searchParams }: { searchParams: SearchParams }) {
  await searchParams;
  const staff = await requireStaff();
  if (staff.location?.kind !== "factory" || !staff.roles.includes("storekeeper")) {
    return <NotForYou title="حركة مواد أولية" text="المواد الأولية لأمين المستودع." />;
  }
  const [materials, supplierOptions, orders] = await Promise.all([
    listRawMaterials(),
    listOptions("suppliers"),
    listPurchaseOrders({ statuses: OPEN_ORDER_STATUSES, limit: 30 }),
  ]);
  const openOrders = orders.map((o) => ({
    id: o.id,
    number: o.number,
    boughtOn: o.boughtOn ? formatLongDate(o.boughtOn) : o.number,
    createdBy: o.createdBy,
    lines: o.lines.map((l) => ({
      materialId: l.materialId,
      qtyBase: l.qtyBase,
      received: l.received,
      unitId: l.unitId,
      factor: l.factor,
    })),
  }));
  const suppliers = usableOptions(supplierOptions, staff.roles).map((s) => s.name);
  return (
    <StaffScreen>
      <ScreenHeader
        title="استلام من مورد"
        subtitle="ضيف كل المواد اللي وصلت بنفس الفاتورة"
        backHref="/factory/raw"
      />
      <RawMoveForm
        key={new Date().toISOString()}
        materials={materials}
        suppliers={suppliers}
        openOrders={openOrders}
      />
    </StaffScreen>
  );
}
