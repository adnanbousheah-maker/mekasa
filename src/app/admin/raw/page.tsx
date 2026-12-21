import { FilterForm } from "@/features/admin/components/FilterForm";
import { listOptions } from "@/features/lists/queries";
import { applyRawFilter, rawFilter, toQuery } from "@/features/reports/filters";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { ExportButton, PageHeader } from "@/features/admin/components/AdminBits";
import {
  AddUnit,
  BranchOrderUnitSelect,
  NewMaterialButton,
  PriceEditor,
  UnitEditor,
} from "@/features/raw/components/AdminRawControls";
import { RawImportButton } from "@/features/raw/components/RawImport";
import { amount, daysLeftLabel, daysTone, formatJod, stockValue } from "@/features/raw/logic";
import { listRawMaterials, rawPrices, recentRawCounts, recentRawMoves } from "@/features/raw/queries";
import Link from "next/link";
import { InlineField } from "@/features/settings/components/InlineField";
import { CategorySelect } from "@/features/lists/components/CategorySelect";
import { categoryChoices } from "@/features/lists/queries";
import { SavedSwitch } from "@/features/settings/components/SavedSwitch";
import {
  setMaterialActiveAction,
  setMaterialBranchOrderableAction,
  updateMaterialMinAction,
  updateMaterialNameAction,
} from "@/features/raw/actions";
import { canEdit, requireManager } from "@/features/auth/session";
import { DAY_NAMES, dayNumberOf } from "@/lib/day-number";
import { businessDate, formatClock } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

// design/admin/AdminRaw.dc.html
export default function AdminRawPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Raw searchParams={searchParams} />
    </Suspense>
  );
}

const KIND = {
  receipt: ["استلام", "bg-ok-soft text-ok-text"],
  issue: ["صرف", "bg-warn-chip text-warn-text"],
  count_adjustment: ["جرد", "bg-quiet-strong text-table-head-text"],
  opening_balance: ["جرد أول", "bg-quiet-strong text-table-head-text"],
  admin_correction: ["تصحيح", "bg-info-soft text-info-text"],
} as const;

const TONE = { danger: "text-danger-text", warn: "text-warn-text", ok: "text-ok-text" } as const;

async function Raw({ searchParams }: { searchParams: SearchParams }) {
  const editor = canEdit(await requireManager());
  const f = rawFilter(await searchParams);
  await connection();
  const [allMaterials, moves, categories, rawOptions, counts, prices] = await Promise.all([
    listRawMaterials(true),
    recentRawMoves(20),
    categoryChoices("raw_categories"),
    listOptions("raw_categories"),
    recentRawCounts(10),
    rawPrices(),
  ]);
  const parentOf = new Map(rawOptions.map((c) => [c.id, c.parentId]));
  const materials = applyRawFilter(allMaterials, f, (id) => parentOf.get(id) ?? null);
  const query = toQuery({ ...f });
  // قيمة الموجود بالمصنع من آخر سعر لكل مادة (الأدمن والمدير العام بس)
  const valueOf = (m: (typeof allMaterials)[number]) => stockValue(m.qty, prices.get(m.id)?.perBase);
  const active = materials.filter((m) => m.isActive);
  const totalValue = active.reduce((sum, m) => sum + (valueOf(m) ?? 0), 0);
  const unpriced = active.filter((m) => !prices.has(m.id));
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const today = businessDate(new Date());
  const when = (at: string) => {
    const d = businessDate(new Date(at));
    return `${d === today ? "اليوم" : DAY_NAMES[dayNumberOf(d)]} ${formatClock(new Date(at))}`;
  };

  return (
    <>
      <PageHeader
        title="المواد الأولية"
        subtitle="الأيام المتبقية محسوبة من معدل الصرف بآخر 14 يوم"
        actions={
          <>
            <Link
              href="/admin/raw/report"
              className="flex h-11 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-white"
            >
              تقرير الاستهلاك
            </Link>
            <Link
              href="/admin/raw/receipts"
              className="flex h-11 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-white"
            >
              تقرير الاستلامات
            </Link>
            <Link
              href="/purchasing"
              className="flex h-11 items-center rounded-xl border border-line-strong bg-surface px-4 text-sm font-semibold"
            >
              المشتريات
            </Link>
            <ExportButton href={`/admin/export/raw${query ? `?${query}` : ""}`} />
            {editor && <RawImportButton />}
            {editor && <NewMaterialButton />}
          </>
        }
      />
      <FilterForm
        action="/admin/raw"
        fields={[
          { kind: "text", name: "q", label: "الاسم أو الكود", value: f.q, placeholder: "طحين، R01…" },
          {
            kind: "select",
            name: "category",
            label: "التصنيف",
            value: f.category,
            options: categories.map((c) => ({ value: c.id, label: c.depth ? `↳ ${c.name}` : c.name })),
          },
          { kind: "check", name: "low", label: "تحت الحد الأدنى بس", value: f.low },
        ]}
        count={{ shown: materials.length, total: allMaterials.length }}
      />
      <section
        aria-label="قيمة المواد"
        className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl border border-line bg-surface px-5 py-4"
      >
        <span className="text-sm text-muted">قيمة المواد الموجودة بالمصنع</span>
        <span className="text-2xl font-bold tabular-nums">{formatJod(totalValue)}</span>
        <span className={`text-[13px] ${unpriced.length ? "text-warn-text" : "text-muted"}`}>
          {unpriced.length ? `${unpriced.length} مادة بدون سعر ما انحسبت` : "كل المواد إلها سعر"}
          {f.q || f.category || f.low ? " · حسب الفلتر" : ""}
        </span>
      </section>
      <div className="scroll-hint overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[1240px] border-collapse text-sm">
          <thead>
            <tr className="bg-table-head text-table-head-text">
              {[
                "المادة",
                "التصنيف",
                "الموجود",
                "السعر",
                "القيمة",
                "الحد الأدنى",
                "صرف يومي",
                "بيكفي",
                "التحويلات",
                "آخر استلام",
                "الفروع بتطلبها",
                "فعّالة",
              ].map((h, i) => (
                <th key={h} scope="col" className={`px-3 py-3 font-semibold ${i === 0 ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {materials.map((m) => {
              const tone = daysTone(m.daysLeft);
              return (
                <tr
                  key={m.id}
                  className={`border-t border-line-soft ${m.belowMin && m.isActive ? "bg-warn-soft" : ""} ${m.isActive ? "" : "opacity-60"}`}
                >
                  <th scope="row" className="px-3 py-2.5 text-right font-semibold">
                    {editor ? (
                      <InlineField
                        label={`اسم ${m.name}`}
                        initial={m.name}
                        onSave={updateMaterialNameAction.bind(null, m.id)}
                        className="w-44"
                      />
                    ) : (
                      m.name
                    )}
                    {m.code && (
                      <span dir="ltr" className="ms-2 text-xs font-normal text-muted">
                        {m.code}
                      </span>
                    )}
                  </th>
                  <td className="px-3 py-2.5 text-center">
                    {editor ? (
                      <CategorySelect
                        target="raw"
                        itemId={m.id}
                        itemName={m.name}
                        value={m.categoryId}
                        choices={categories}
                      />
                    ) : (
                      <span className="text-[13px] text-muted">
                        {(m.categoryId && categoryName.get(m.categoryId)) || "—"}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center font-semibold tabular-nums">
                    {amount(m.qty, m.baseUnit)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {editor ? (
                      <PriceEditor
                        materialId={m.id}
                        materialName={m.name}
                        baseUnit={m.baseUnit}
                        units={m.units}
                        initial={prices.get(m.id) ?? null}
                      />
                    ) : prices.has(m.id) ? (
                      <span className="tabular-nums">
                        {formatJod(prices.get(m.id)!.price)} لل{prices.get(m.id)!.unitName ?? m.baseUnit}
                      </span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center font-semibold tabular-nums">
                    {valueOf(m) === null ? <span className="text-muted">—</span> : formatJod(valueOf(m)!)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <span className="inline-flex items-center gap-1">
                      {editor ? (
                        <InlineField
                          numeric
                          label={`الحد الأدنى لـ ${m.name}`}
                          initial={String(m.minQty)}
                          onSave={updateMaterialMinAction.bind(null, m.id)}
                          className="w-16"
                        />
                      ) : (
                        <span className="tabular-nums">{m.minQty}</span>
                      )}
                      <span className="text-xs text-muted">{m.baseUnit}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center tabular-nums">
                    {m.dailyIssue ? amount(m.dailyIssue, m.baseUnit) : "—"}
                  </td>
                  <td className={`px-3 py-2.5 text-center font-bold ${tone ? TONE[tone] : "text-muted"}`}>
                    {daysLeftLabel(m.daysLeft) ?? "—"}
                  </td>
                  <td className="px-3 py-2.5 text-center text-[13px]">
                    <span className="flex flex-col items-center gap-1">
                      {m.units.map((u) => (
                        <UnitEditor
                          key={u.id}
                          unit={u}
                          baseUnit={m.baseUnit}
                          label={`${u.name} = ${amount(u.factor, m.baseUnit)}`}
                          editable={editor}
                        />
                      ))}
                      {editor && <AddUnit materialId={m.id} baseUnit={m.baseUnit} />}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center text-[13px] text-muted">
                    {m.lastReceipt
                      ? `${when(m.lastReceipt.at)} · ${m.lastReceipt.enteredQty && m.lastReceipt.unitName ? `${m.lastReceipt.enteredQty} ${m.lastReceipt.unitName}` : amount(m.lastReceipt.qtyBase, m.baseUnit)}`
                      : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {editor ? (
                      <span className="flex flex-col items-center gap-1.5">
                        <SavedSwitch
                          size="sm"
                          label={`${m.name} بتنطلب من الفروع`}
                          initial={m.branchOrderable}
                          onSave={setMaterialBranchOrderableAction.bind(null, m.id)}
                        />
                        {m.branchOrderable && m.units.length > 0 && (
                          <BranchOrderUnitSelect
                            materialId={m.id}
                            materialName={m.name}
                            baseUnit={m.baseUnit}
                            units={m.units}
                            initial={m.branchOrderUnitId}
                          />
                        )}
                      </span>
                    ) : m.branchOrderable ? (
                      "✓"
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {editor ? (
                      <SavedSwitch
                        size="sm"
                        label={`${m.name} فعّالة`}
                        initial={m.isActive}
                        onSave={setMaterialActiveAction.bind(null, m.id)}
                      />
                    ) : m.isActive ? (
                      "✓"
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <section
        aria-label="آخر جرودات المواد"
        className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-5"
      >
        <h2 className="text-[17px] font-bold">آخر جرودات المواد</h2>
        {counts.length === 0 && <span className="text-sm text-muted">ما في جرودات لسا.</span>}
        {counts.map((c) => (
          <Link
            key={c.id}
            href={`/admin/raw/counts/${c.id}`}
            className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-line-soft py-2 text-sm last:border-b-0"
          >
            <span className="font-semibold">
              {c.locationName} · {when(c.startedAt)}
            </span>
            <span className="text-muted">
              {c.lineCount} مادة · {c.countedBy} · {editor ? "شوف وصحّح" : "شوف"}
            </span>
          </Link>
        ))}
      </section>
      <section className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-[17px] font-bold">آخر الحركات</h2>
        {moves.length === 0 && <span className="text-sm text-muted">ما في حركات لسا.</span>}
        {moves.map((m) => (
          <div
            key={m.id}
            className="flex flex-wrap items-center gap-3 border-b border-line-soft py-2 text-sm last:border-b-0"
          >
            <span className={`rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${KIND[m.kind][1]}`}>
              {KIND[m.kind][0]}
            </span>
            <span className="grow">
              {m.materialName} ·{" "}
              {m.enteredQty && m.unitName
                ? `${m.enteredQty} ${m.unitName} (${amount(Math.abs(m.qtyBase), m.baseUnit)})`
                : amount(Math.abs(m.qtyBase), m.baseUnit)}
              {m.kind === "count_adjustment"
                ? ` · فرق ${m.qtyBase > 0 ? "+" : "−"}${amount(Math.abs(m.qtyBase), m.baseUnit)}`
                : ""}
              {m.supplierName ? ` · ${m.supplierName}` : ""}
            </span>
            {m.invoicePath && m.kind === "receipt" && (
              <a
                href={`/admin/raw/invoice/${m.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center rounded-xl border border-line px-3 text-xs font-semibold"
              >
                شوف الفاتورة
              </a>
            )}
            <span className="text-muted">
              {m.by} · {when(m.at)}
            </span>
          </div>
        ))}
      </section>
    </>
  );
}
