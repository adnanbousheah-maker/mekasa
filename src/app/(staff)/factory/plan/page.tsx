import { connection } from "next/server";
import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { requireStaff } from "@/features/auth/session";
import { NotForYou } from "@/features/orders/components/OrderBits";
import { ProductionPlanTable } from "@/features/orders/components/ProductionPlanTable";
import { planDay } from "@/features/orders/plan";
import { productionPlan } from "@/features/orders/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// خطة الإنتاج اليومي للمصنع: الحد الأدنى + نواقص الطلبية − المتبقي بعد الإخراج
export default function FactoryPlanPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <FactoryPlan searchParams={searchParams} />
    </Suspense>
  );
}

async function FactoryPlan({ searchParams }: { searchParams: SearchParams }) {
  const { date: param } = await searchParams;
  const staff = await requireStaff();
  if (
    staff.location?.kind !== "factory" ||
    !(staff.roles.includes("dispatcher") || staff.roles.includes("storekeeper"))
  ) {
    return <NotForYou title="خطة الإنتاج اليومي" text="هالشاشة لموظفين المصنع." />;
  }
  await connection();
  const now = new Date();
  const latest = planDay(now);
  const date = typeof param === "string" && ISO.test(param) && param <= latest ? param : latest;
  return (
    <StaffScreen>
      <div className="print:hidden">
        <ScreenHeader title="خطة الإنتاج اليومي" />
      </div>
      <ProductionPlanTable
        plan={await productionPlan(date)}
        date={date}
        latest={latest}
        now={now}
        basePath="/factory/plan"
      />
    </StaffScreen>
  );
}
