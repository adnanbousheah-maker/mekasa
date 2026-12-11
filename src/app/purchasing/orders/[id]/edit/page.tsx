import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { canPurchase, requirePurchasing } from "@/features/auth/session";
import { listOptions } from "@/features/lists/queries";
import { usableOptions } from "@/features/lists/types";
import { OrderForm } from "@/features/purchasing/components/OrderForm";
import { getPurchaseOrder, purchaseMaterials } from "@/features/purchasing/queries";

type Params = Promise<{ id: string }>;

// تعديل مسودة أمر شراء (بعد الإرسال ما بيتعدّل)
export default function EditOrderPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <EditOrder params={params} />
    </Suspense>
  );
}

async function EditOrder({ params }: { params: Params }) {
  const { id } = await params;
  const staff = await requirePurchasing();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [order, materials, supplierOptions] = await Promise.all([
    getPurchaseOrder(id),
    purchaseMaterials(),
    listOptions("suppliers"),
  ]);
  if (!order) notFound();
  if (order.status !== "draft" || !canPurchase(staff)) redirect(`/purchasing/orders/${id}`);
  return (
    <StaffScreen>
      <ScreenHeader title={`عدّل ${order.number}`} subtitle="مسودة" backHref={`/purchasing/orders/${id}`} />
      <OrderForm
        key={new Date().toISOString()}
        materials={materials}
        suppliers={usableOptions(supplierOptions, staff.roles).map((s) => s.name)}
        initial={{
          id: order.id,
          supplierName: order.supplierName,
          expectedOn: order.expectedOn,
          note: order.note ?? "",
          lines: order.lines.map((l) => ({
            materialId: l.materialId,
            unitId: l.unitId,
            qty: l.enteredQty,
            requestLineId: l.requestLineId,
          })),
        }}
      />
    </StaffScreen>
  );
}
