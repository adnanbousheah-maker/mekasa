import Link from "next/link";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { ExportButton, PageHeader } from "@/features/admin/components/AdminBits";
import { requireManager } from "@/features/auth/session";
import { RawPeriodNav, RawReportTabs } from "@/features/raw/components/RawReportNav";
import { rawReceiptsReport } from "@/features/raw/queries";
import { resolveRawPeriod } from "@/features/raw/raw-period";
import { ReceiptsReportBody } from "@/features/raw/components/ReceiptsReportBody";
import { applyReceiptFilters, groupDeliveries, parseReceiptFilters } from "@/features/raw/receipts-report";
import { countDay, formatLongDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

// تقرير استلامات المواد الأولية (10 ديسمبر): مين استلم شو، بفاتورة أو بدون، يوم يوم.
// استعلام واحد محصور بالفترة، والفواتير بتنفتح برابط مؤقت وقت الكبس (/admin/raw/invoice/{id}).
export default function RawReceiptsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <RawReceipts searchParams={searchParams} />
    </Suspense>
  );
}

async function RawReceipts({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  await requireManager();
  const today = countDay(new Date());
  const period = resolveRawPeriod(today, one(params.p), one(params.from), one(params.to));
  const filters = parseReceiptFilters(params);
  const all = groupDeliveries(await rawReceiptsReport(period.from, period.to));
  const shown = applyReceiptFilters(all, filters);

  const periodQuery = new URLSearchParams({
    p: period.preset,
    ...(period.preset === "custom" ? { from: period.from, to: period.to } : {}),
  });
  const filterEntries = (f: Partial<typeof filters>): [string, string][] => {
    const m = { ...filters, ...f };
    return [
      ...(m.by ? [["by", m.by] as [string, string]] : []),
      ...(m.invoice !== "all" ? [["inv", m.invoice] as [string, string]] : []),
      ...(m.supplier ? [["sup", m.supplier] as [string, string]] : []),
      ...(m.order !== "all" ? [["po", m.order] as [string, string]] : []),
    ];
  };
  const href = (f: Partial<typeof filters>) =>
    `/admin/raw/receipts?${new URLSearchParams([...periodQuery, ...filterEntries(f)])}`;
  const exportQuery = new URLSearchParams([...periodQuery, ...filterEntries({})]);

  return (
    <>
      <PageHeader
        title="تقارير المواد الأولية"
        subtitle={`${formatLongDate(period.from)}${period.from !== period.to ? ` – ${formatLongDate(period.to)}` : ""}`}
        actions={<ExportButton href={`/admin/export/raw-receipts?${exportQuery}`} />}
      />
      <Link href="/admin/raw" className="text-sm text-muted underline">
        ← المواد الأولية
      </Link>
      <RawReportTabs current="receipts" query={periodQuery.toString()} />
      <RawPeriodNav
        path="/admin/raw/receipts"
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
    </>
  );
}
