import { Suspense } from "react";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { StaffLoading } from "@/components/ui/StaffScreen";
import { requirePurchasing } from "@/features/auth/session";
import { RawPeriodNav } from "@/features/raw/components/RawReportNav";
import { ReceiptsReportBody } from "@/features/raw/components/ReceiptsReportBody";
import { rawReceiptsReport } from "@/features/raw/queries";
import { resolveRawPeriod } from "@/features/raw/raw-period";
import {
  applyReceiptFilters,
  groupDeliveries,
  parseReceiptFilters,
  type ReceiptFilters,
} from "@/features/raw/receipts-report";
import { countDay, formatLongDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

// شو استلم المستودع: نفس تقرير الاستلامات بلوحة الإدارة، مع فلتر "على أمر شراء"
export default function PurchasingReceiptsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <Receipts searchParams={searchParams} />
    </Suspense>
  );
}

async function Receipts({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  await requirePurchasing();
  const today = countDay(new Date());
  const period = resolveRawPeriod(today, one(params.p), one(params.from), one(params.to), "week");
  const filters = parseReceiptFilters(params);
  const all = groupDeliveries(await rawReceiptsReport(period.from, period.to));
  const shown = applyReceiptFilters(all, filters);
  const periodQuery = new URLSearchParams({
    p: period.preset,
    ...(period.preset === "custom" ? { from: period.from, to: period.to } : {}),
  });
  const filterEntries = (f: Partial<ReceiptFilters>): [string, string][] => {
    const m = { ...filters, ...f };
    return [
      ...(m.by ? [["by", m.by] as [string, string]] : []),
      ...(m.invoice !== "all" ? [["inv", m.invoice] as [string, string]] : []),
      ...(m.supplier ? [["sup", m.supplier] as [string, string]] : []),
      ...(m.order !== "all" ? [["po", m.order] as [string, string]] : []),
    ];
  };
  const href = (f: Partial<ReceiptFilters>) =>
    `/purchasing/receipts?${new URLSearchParams([...periodQuery, ...filterEntries(f)])}`;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 px-4 pt-4 pb-6">
      <ScreenHeader
        title="شو استلم المستودع"
        subtitle={`${formatLongDate(period.from)}${period.from !== period.to ? ` – ${formatLongDate(period.to)}` : ""}`}
        backHref="/purchasing"
      />
      <RawPeriodNav
        path="/purchasing/receipts"
        preset={period.preset}
        from={period.from}
        to={period.to}
        today={today}
        keep={Object.fromEntries(filterEntries({}))}
      />
      <ReceiptsReportBody
        all={all}
        shown={shown}
        filters={filters}
        href={href}
        invoiceHref={(id) => `/admin/raw/invoice/${id}`}
      />
    </main>
  );
}
