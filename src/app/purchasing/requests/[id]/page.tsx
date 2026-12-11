import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { canPurchase, requirePurchasing } from "@/features/auth/session";
import { RequestActions } from "@/features/purchasing/components/RequestActions";
import { RequestCard } from "@/features/purchasing/components/RequestCard";
import { getPurchaseRequest, purchaseMaterials } from "@/features/purchasing/queries";
import { amount, daysLeftLabel } from "@/features/raw/logic";

type Params = Promise<{ id: string }>;

// طلب شراء من المستودع: الأسطر والموجود هلا، والرد عليه
export default function RequestPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Request params={params} />
    </Suspense>
  );
}

async function Request({ params }: { params: Params }) {
  const { id } = await params;
  const staff = await requirePurchasing();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [request, materials] = await Promise.all([getPurchaseRequest(id), purchaseMaterials()]);
  if (!request) notFound();
  const now = new Map(materials.map((m) => [m.id, m]));
  const open = ["sent", "seen", "partly_ordered"].includes(request.status);
  return (
    <StaffScreen>
      <ScreenHeader title="طلب شراء من المستودع" backHref="/purchasing/requests" />
      <RequestCard request={request} />
      <section
        aria-label="الموجود هلا"
        className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4"
      >
        <h2 className="text-[15px] font-bold">الموجود هلا</h2>
        <ul className="flex flex-col">
          {request.lines.map((l) => {
            const m = now.get(l.materialId);
            const days = daysLeftLabel(m?.daysLeft ?? null);
            return (
              <li
                key={l.id}
                className="flex flex-col gap-0.5 border-b border-line-soft py-2 text-sm last:border-b-0"
              >
                <b>{l.materialName}</b>
                <span className={m?.belowMin ? "text-danger-text" : "text-muted"}>
                  {m ? `${amount(m.qty, m.baseUnit)} · الأدنى ${amount(m.minQty, m.baseUnit)}` : "—"}
                  {days ? ` · بيكفي ${days}` : ""}
                  {m && m.onTheWay > 0 ? ` · بالطريق ${amount(m.onTheWay, m.baseUnit)}` : ""}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      {open && canPurchase(staff) && (
        <RequestActions id={request.id} seen={request.seenAt !== null} canOrder />
      )}
    </StaffScreen>
  );
}
