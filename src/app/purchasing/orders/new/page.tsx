import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { canPurchase, requirePurchasing } from "@/features/auth/session";
import { NotForYou } from "@/features/orders/components/OrderBits";
import { listOptions } from "@/features/lists/queries";
import { usableOptions } from "@/features/lists/types";
import { OrderForm, type OrderDraftLine } from "@/features/purchasing/components/OrderForm";
import { suggestOrder } from "@/features/purchasing/logic";
import { getPurchaseRequest, purchaseMaterials } from "@/features/purchasing/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const UUID = /^[0-9a-f-]{36}$/i;

// أمر شراء جديد: فاضي، أو من النواقص (?m=)، أو من طلب المستودع (?request=)
export default function NewOrderPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <NewOrder searchParams={searchParams} />
    </Suspense>
  );
}

async function NewOrder({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const staff = await requirePurchasing();
  if (!canPurchase(staff)) return <NotForYou title="أمر شراء" text="أوامر الشراء للمشتريات." />;
  const requestId = typeof params.request === "string" && UUID.test(params.request) ? params.request : null;
  const picked = typeof params.m === "string" ? params.m.split(",").filter((id) => UUID.test(id)) : [];
  const [materials, supplierOptions, request] = await Promise.all([
    purchaseMaterials(),
    listOptions("suppliers"),
    requestId ? getPurchaseRequest(requestId) : Promise.resolve(null),
  ]);
  const byId = new Map(materials.map((m) => [m.id, m]));

  let lines: OrderDraftLine[] = [];
  if (request) {
    // أسطر الطلب اللي لسا ما عليها أمر، بنفس اللي كتبه أمين المستودع
    lines = request.lines
      .filter((l) => l.orderNumbers.length === 0)
      .map((l) => ({ materialId: l.materialId, unitId: l.unitId, qty: l.enteredQty, requestLineId: l.id }));
  } else {
    lines = picked.flatMap((id) => {
      const m = byId.get(id);
      if (!m) return [];
      const s = suggestOrder(m, m.packs);
      const pack = [...m.packs].sort((a, b) => b.factor - a.factor)[0];
      return [{ materialId: id, unitId: s?.unitId ?? pack?.id ?? null, qty: s?.qty ?? 1 }];
    });
  }
  // إذا كل المواد آخر مرة إجت من نفس المورد، منعبّيه
  const lastSuppliers = [...new Set(lines.map((l) => byId.get(l.materialId)?.lastSupplier ?? ""))];
  const supplier = lastSuppliers.length === 1 ? lastSuppliers[0]! : "";

  return (
    <StaffScreen>
      <ScreenHeader
        title="أمر شراء جديد"
        subtitle={request ? "من طلب المستودع" : "لمورد واحد"}
        backHref={request ? `/purchasing/requests/${request.id}` : "/purchasing"}
      />
      <OrderForm
        key={new Date().toISOString()}
        materials={materials}
        suppliers={usableOptions(supplierOptions, staff.roles).map((s) => s.name)}
        initial={{ id: null, supplierName: supplier, expectedOn: null, note: "", lines }}
      />
    </StaffScreen>
  );
}
