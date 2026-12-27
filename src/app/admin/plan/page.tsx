import { connection } from "next/server";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { PageHeader } from "@/features/admin/components/AdminBits";
import { requireManager } from "@/features/auth/session";
import { ProductionPlanTable } from "@/features/orders/components/ProductionPlanTable";
import { planDay } from "@/features/orders/plan";
import { productionPlan } from "@/features/orders/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// خطة الإنتاج اليومي للإدارة: نفس ورقة المصنع، مع Excel
export default function AdminPlanPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminPlan searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminPlan({ searchParams }: { searchParams: SearchParams }) {
  const { date: param } = await searchParams;
  await requireManager();
  await connection();
  const now = new Date();
  const latest = planDay(now);
  const date = typeof param === "string" && ISO.test(param) && param <= latest ? param : latest;
  return (
    <>
      <div className="print:hidden">
        <PageHeader title="خطة الإنتاج اليومي" subtitle="نفس الورقة اللي بيشوفها المصنع" />
      </div>
      <ProductionPlanTable
        plan={await productionPlan(date)}
        date={date}
        latest={latest}
        now={now}
        basePath="/admin/plan"
        exportHref={`/admin/export/production-plan?date=${date}`}
      />
    </>
  );
}
