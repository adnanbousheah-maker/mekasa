import Link from "next/link";
import { amount } from "@/features/raw/logic";
import {
  lineAmount,
  summarizeByMaterial,
  summarizeByStaff,
  type Delivery,
  type InvoiceFilter,
  type OrderFilter,
  type ReceiptFilters,
} from "@/features/raw/receipts-report";
import { StatTile } from "@/features/reports/components/ReportBits";
import { formatClock, formatLongDate } from "@/lib/time";

const INVOICE_LABELS: Record<InvoiceFilter, string> = {
  all: "الكل",
  with: "بفاتورة",
  without: "بدون فاتورة",
};

const ORDER_LABELS: Record<OrderFilter, string> = {
  all: "الكل",
  with: "على أمر شراء",
  without: "بدون أمر",
};

const chip = (on: boolean) =>
  `flex h-10 shrink-0 items-center rounded-[10px] px-3.5 text-sm ${on ? "bg-ink font-semibold text-white" : "border border-line-strong bg-surface"}`;

/**
 * تقرير استلامات المواد الأولية (10 ديسمبر): مين استلم شو، بفاتورة أو بدون، يوم يوم.
 * نفسه بلوحة الإدارة (/admin/raw/receipts) وعند المشتريات (/purchasing/receipts، 11 ديسمبر).
 */
export function ReceiptsReportBody({
  all,
  shown,
  filters,
  href,
  invoiceHref,
}: {
  all: Delivery[];
  shown: Delivery[];
  filters: ReceiptFilters;
  href: (f: Partial<ReceiptFilters>) => string;
  invoiceHref: (movementId: number) => string;
}) {
  const staff = summarizeByStaff(all);
  const suppliers = [...new Set(all.map((d) => d.supplierName).filter((s): s is string => !!s))].sort(
    (a, b) => a.localeCompare(b, "ar"),
  );
  const hasNoSupplier = all.some((d) => !d.supplierName);
  const hasOrders = all.some((d) => d.orderNumber);
  const withInvoice = shown.filter((d) => d.invoiceMovementId !== null).length;
  const withoutInvoice = shown.length - withInvoice;
  const lines = shown.reduce((n, d) => n + d.lines.length, 0);
  const materials = summarizeByMaterial(shown);
  const days = [...new Set(shown.map((d) => d.day))];
  const filtered = filters.by || filters.invoice !== "all" || filters.supplier || filters.order !== "all";

  return (
    <>
      <div className="flex flex-wrap gap-2.5">
        <StatTile label="استلامات" value={String(shown.length)} note={`${lines} سطر مواد`} />
        <StatTile label="بفاتورة" value={String(withInvoice)} />
        <div
          className={`flex min-w-[170px] flex-1 flex-col gap-1 rounded-2xl border p-4 ${withoutInvoice ? "border-danger bg-danger-soft" : "border-line bg-surface"}`}
        >
          <span className="text-[13px] text-muted">بدون فاتورة</span>
          <span
            className={`text-[26px] leading-tight font-bold tabular-nums ${withoutInvoice ? "text-danger-text" : ""}`}
          >
            {withoutInvoice}
          </span>
          {withoutInvoice > 0 && filters.invoice !== "without" && (
            <Link
              href={href({ invoice: "without" })}
              className="text-xs font-semibold text-danger-text underline"
            >
              اعرضهم بس
            </Link>
          )}
        </div>
      </div>

      <section aria-label="حسب الموظف" className="flex flex-col gap-2.5">
        <h2 className="text-[17px] font-bold">مين استلم</h2>
        {staff.length === 0 && <p className="text-sm text-muted">ما في استلامات بهالفترة.</p>}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {staff.map((s) => {
            const on = filters.by === (s.byId ?? "");
            return (
              <Link
                key={s.byId ?? "-"}
                href={href({ by: on ? "" : (s.byId ?? "") })}
                aria-current={on ? "true" : undefined}
                className={`flex flex-col gap-2 rounded-2xl border bg-surface p-4 ${on ? "border-ink ring-2 ring-ink" : "border-line"}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <b className="text-[16px]">{s.by}</b>
                  <span className="text-xs text-muted">
                    {on ? "✓ مفلتر عليه · كبسة بتشيله" : "كبسة بتفلتر"}
                  </span>
                </span>
                <span className="text-sm">
                  <b className="text-xl tabular-nums">{s.deliveries}</b> استلام · {s.lines} سطر
                </span>
                <span className="flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full bg-ok-soft px-2.5 py-1 font-semibold text-ok-text">
                    {s.withInvoice} بفاتورة
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 font-semibold ${s.withoutInvoice ? "bg-danger-soft text-danger-text" : "bg-quiet text-muted"}`}
                  >
                    {s.withoutInvoice} بدون فاتورة
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
        <nav aria-label="الفاتورة" className="flex flex-wrap gap-1.5">
          {(["all", "with", "without"] as const).map((v) => (
            <Link
              key={v}
              href={href({ invoice: v })}
              aria-current={filters.invoice === v ? "page" : undefined}
              className={chip(filters.invoice === v)}
            >
              {INVOICE_LABELS[v]}
            </Link>
          ))}
        </nav>
        {hasOrders && (
          <nav aria-label="أمر الشراء" className="flex flex-wrap gap-1.5">
            {(["all", "with", "without"] as const).map((v) => (
              <Link
                key={v}
                href={href({ order: v })}
                aria-current={filters.order === v ? "page" : undefined}
                className={chip(filters.order === v)}
              >
                {ORDER_LABELS[v]}
              </Link>
            ))}
          </nav>
        )}
        {(suppliers.length > 0 || hasNoSupplier) && (
          <nav aria-label="المورد" className="flex flex-wrap gap-1.5">
            <Link
              href={href({ supplier: "" })}
              aria-current={!filters.supplier ? "page" : undefined}
              className={chip(!filters.supplier)}
            >
              كل الموردين
            </Link>
            {suppliers.map((s) => (
              <Link
                key={s}
                href={href({ supplier: s })}
                aria-current={filters.supplier === s ? "page" : undefined}
                className={chip(filters.supplier === s)}
              >
                {s}
              </Link>
            ))}
            {hasNoSupplier && (
              <Link
                href={href({ supplier: "-" })}
                aria-current={filters.supplier === "-" ? "page" : undefined}
                className={chip(filters.supplier === "-")}
              >
                بدون مورد
              </Link>
            )}
          </nav>
        )}
        {filtered && (
          <p className="text-sm text-muted">
            عم يبين {shown.length} من {all.length} استلام ·{" "}
            <Link href={href({ by: "", invoice: "all", supplier: "", order: "all" })} className="underline">
              شيل الفلاتر
            </Link>
          </p>
        )}
      </div>

      <section aria-label="الاستلامات يوم يوم" className="flex flex-col gap-4">
        <h2 className="text-[17px] font-bold">الاستلامات يوم يوم</h2>
        {shown.length === 0 && <p className="text-sm text-muted">ما في استلامات.</p>}
        {days.map((day) => {
          const list = shown.filter((d) => d.day === day);
          const missing = list.filter((d) => d.invoiceMovementId === null).length;
          return (
            <div key={day} className="flex flex-col gap-2">
              <h3 className="flex items-center justify-between gap-2 border-b border-line pb-1.5 text-sm font-bold">
                <span>{formatLongDate(day)}</span>
                <span className="text-xs font-normal text-muted">
                  {list.length} استلام{missing ? ` · ${missing} بدون فاتورة` : ""}
                </span>
              </h3>
              {list.map((d) => {
                const noInvoice = d.invoiceMovementId === null;
                return (
                  <article
                    key={d.key}
                    className={`flex flex-col gap-2.5 rounded-2xl border bg-surface p-4 ${noInvoice ? "border-s-4 border-danger-line border-s-danger" : "border-s-4 border-line border-s-ok"}`}
                  >
                    <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="text-lg font-bold tabular-nums">{formatClock(new Date(d.at))}</span>
                      <span className="text-sm">
                        استلم <b>{d.by || "غير معروف"}</b>
                        {d.supplierName ? (
                          <>
                            {" "}
                            من <b>{d.supplierName}</b>
                          </>
                        ) : (
                          <span className="text-muted"> · بدون مورد</span>
                        )}
                        {d.orderNumber && <span className="text-info-text"> · على {d.orderNumber}</span>}
                      </span>
                      <span className="ms-auto">
                        {noInvoice ? (
                          <span className="inline-flex min-h-10 items-center rounded-xl bg-danger-soft px-3 text-xs font-bold text-danger-text">
                            ✕ بدون فاتورة
                          </span>
                        ) : (
                          <a
                            href={invoiceHref(d.invoiceMovementId!)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-10 items-center rounded-xl border border-ok bg-ok-soft px-3 text-xs font-bold text-ok-text"
                          >
                            🧾 شوف الفاتورة
                          </a>
                        )}
                      </span>
                    </header>
                    <ul className="flex flex-col divide-y divide-line-soft rounded-xl bg-quiet px-3">
                      {d.lines.map((l) => (
                        <li key={l.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                          <span className="font-semibold">{l.materialName}</span>
                          <span className="text-end tabular-nums">{lineAmount(l)}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          );
        })}
      </section>

      {materials.length > 0 && (
        <section
          aria-label="حسب المادة"
          className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 md:p-5"
        >
          <h2 className="text-[17px] font-bold">مجموع كل مادة</h2>
          <ul className="flex flex-col">
            {materials.map((m) => (
              <li
                key={m.materialId}
                className="flex items-baseline justify-between gap-3 border-b border-line-soft py-2 text-sm last:border-b-0"
              >
                <span>
                  <b>{m.materialName}</b>
                  <span className="text-muted"> · {m.times === 1 ? "مرة" : `${m.times} مرات`}</span>
                </span>
                <span className="text-end font-semibold tabular-nums">
                  {m.packs
                    ? `${m.packs.count} ${m.packs.unitName} (${amount(m.qtyBase, m.baseUnit)})`
                    : amount(m.qtyBase, m.baseUnit)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
