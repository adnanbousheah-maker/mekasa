"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { FixedFooter } from "@/components/ui/FixedFooter";
import { amount } from "@/features/raw/logic";
import { guardNetwork } from "@/lib/network";
import { savePurchaseOrderAction } from "../actions";
import { isShortage } from "../logic";
import type { PurchaseMaterial } from "../queries";

export interface OrderDraftLine {
  materialId: string;
  unitId: string | null;
  qty: number;
  requestLineId?: string | null;
}

export interface OrderDraft {
  id: string | null;
  supplierName: string;
  expectedOn: string | null;
  note: string;
  lines: OrderDraftLine[];
}

type Line = {
  key: number;
  materialId: string;
  unitId: string | null;
  qty: string;
  requestLineId: string | null;
};

const toNumber = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));
const chip = (on: boolean) =>
  `h-11 rounded-full px-4 text-sm ${on ? "border-2 border-ink bg-quiet font-semibold" : "border border-line-strong bg-surface"}`;

/** أمر شراء لمورد واحد: المواد بتعبئتها ويوم الوصول. بينحفظ مسودة، والإرسال من صفحة الأمر. */
export function OrderForm({
  materials,
  suppliers,
  initial,
}: {
  materials: PurchaseMaterial[];
  suppliers: string[];
  initial: OrderDraft;
}) {
  const router = useRouter();
  const byId = new Map(materials.map((m) => [m.id, m]));
  const [lines, setLines] = useState<Line[]>(() =>
    initial.lines
      .filter((l) => byId.has(l.materialId))
      .map((l, i) => ({
        key: i,
        materialId: l.materialId,
        unitId: l.unitId,
        qty: String(l.qty),
        requestLineId: l.requestLineId ?? null,
      })),
  );
  const [supplier, setSupplier] = useState(initial.supplierName);
  const [expectedOn, setExpectedOn] = useState(initial.expectedOn ?? "");
  const [note, setNote] = useState(initial.note);
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const used = new Set(lines.map((l) => l.materialId));
  const add = (id: string) => {
    const m = byId.get(id);
    const pack = m ? [...m.packs].sort((a, b) => b.factor - a.factor)[0] : undefined;
    setLines((ls) => [
      ...ls,
      { key: Date.now(), materialId: id, unitId: pack?.id ?? null, qty: "1", requestLineId: null },
    ]);
    setPicking(false);
    setSearch("");
  };
  const update = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const valid = supplier.trim().length > 0 && lines.length > 0 && lines.every((l) => toNumber(l.qty) > 0);

  const save = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await savePurchaseOrderAction({
          id: initial.id,
          supplierName: supplier,
          expectedOn: expectedOn || null,
          note,
          lines: lines.map((l) => ({
            materialId: l.materialId,
            unitId: l.unitId,
            qty: toNumber(l.qty),
            requestLineId: l.requestLineId,
          })),
        });
        if (result.status === "error") setError(result.message);
        else router.replace(`/purchasing/orders/${result.id ?? initial.id}?saved=1`);
      }, setError),
    );

  const choices = materials.filter(
    (m) =>
      !used.has(m.id) &&
      (!search.trim() || m.name.includes(search.trim()) || m.code?.includes(search.trim().toUpperCase())),
  );

  return (
    <div className="flex grow flex-col gap-5">
      <section aria-label="المورد" className="flex flex-col gap-2">
        <span className="text-[15px] font-semibold">المورد</span>
        {suppliers.length > 0 && (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="اختار المورد">
            {suppliers.map((name) => (
              <button
                key={name}
                type="button"
                role="radio"
                aria-checked={supplier === name}
                onClick={() => setSupplier(name)}
                className={`min-h-12 rounded-xl px-3.5 text-[15px] ${supplier === name ? "border-2 border-ink bg-quiet font-semibold" : "border border-line-strong bg-surface"}`}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        <input
          aria-label="اسم المورد"
          value={suppliers.includes(supplier) ? "" : supplier}
          maxLength={80}
          onChange={(e) => setSupplier(e.target.value)}
          placeholder={suppliers.length > 0 ? "مورد ثاني (اكتبه)" : "اسم المورد"}
          className="h-12 rounded-xl border border-line-strong bg-surface px-3"
        />
      </section>

      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-semibold">إيمتى بيوصل؟</span>
        <input
          type="date"
          value={expectedOn}
          onChange={(e) => setExpectedOn(e.target.value)}
          className="h-12 rounded-xl border border-line-strong bg-surface px-3"
        />
      </label>

      <ul className="flex flex-col gap-3" aria-label="المواد">
        {lines.map((l) => {
          const m = byId.get(l.materialId)!;
          const unit = m.packs.find((u) => u.id === l.unitId) ?? null;
          const base = (toNumber(l.qty) || 0) * (unit?.factor ?? 1);
          return (
            <li
              key={l.key}
              aria-label={m.name}
              className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="flex flex-col">
                  <span className="text-[17px] font-semibold">{m.name}</span>
                  <span className={`text-[13px] ${m.belowMin ? "text-danger-text" : "text-muted"}`}>
                    الموجود {amount(m.qty, m.baseUnit)} · الأدنى {amount(m.minQty, m.baseUnit)}
                    {m.onTheWay > 0 ? ` · بالطريق ${amount(m.onTheWay, m.baseUnit)}` : ""}
                  </span>
                  {l.requestLineId && <span className="text-xs text-info-text">من طلب المستودع</span>}
                </span>
                <button
                  type="button"
                  aria-label={`شيل ${m.name}`}
                  onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                  className="h-10 shrink-0 rounded-lg px-3 text-sm text-danger-text"
                >
                  شيل
                </button>
              </div>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`وحدة ${m.name}`}>
                {m.packs.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    role="radio"
                    aria-checked={l.unitId === u.id}
                    onClick={() => update(l.key, { unitId: u.id })}
                    className={chip(l.unitId === u.id)}
                  >
                    {u.name} ({amount(u.factor, m.baseUnit)})
                  </button>
                ))}
                <button
                  type="button"
                  role="radio"
                  aria-checked={l.unitId === null}
                  onClick={() => update(l.key, { unitId: null })}
                  className={chip(l.unitId === null)}
                >
                  {m.baseUnit}
                </button>
              </div>
              <div className="flex items-center gap-3">
                <input
                  inputMode="decimal"
                  aria-label={`كمية ${m.name}`}
                  value={l.qty}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => update(l.key, { qty: e.target.value })}
                  className="h-12 w-28 rounded-xl border border-line-strong text-center text-xl font-bold"
                />
                <span className="text-sm text-muted">= {amount(base, m.baseUnit)}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => setPicking(true)}
        className="flex h-14 items-center justify-center rounded-[14px] border-2 border-dashed border-line-strong text-[17px] font-semibold"
      >
        + {lines.length === 0 ? "اختار المادة" : "ضيف مادة ثانية"}
      </button>

      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-semibold">ملاحظة للمورد (اختياري)</span>
        <textarea
          value={note}
          maxLength={300}
          rows={2}
          onChange={(e) => setNote(e.target.value)}
          className="rounded-xl border border-line-strong bg-surface p-3"
        />
      </label>

      <FixedFooter>
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-3 py-2 text-center text-sm text-danger-text"
          >
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={isSaving || !valid}
          onClick={save}
          className="flex h-14 w-full items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white disabled:opacity-40"
        >
          {isSaving ? "لحظة…" : !supplier.trim() ? "اختار المورد" : "احفظ الأمر"}
        </button>
      </FixedFooter>

      <Dialog open={picking} onClose={() => setPicking(false)} title="اختار المادة">
        <input
          aria-label="دوّر على مادة"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="دوّر…"
          className="mb-2 h-11 w-full rounded-xl border border-line-strong bg-surface px-3"
        />
        <ul className="flex max-h-[55vh] flex-col gap-1.5 overflow-y-auto">
          {choices.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => add(m.id)}
                className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-3 text-start hover:bg-quiet"
              >
                <span className="font-semibold">
                  {isShortage(m) && <span className="text-warn-text">● </span>}
                  {m.name}
                </span>
                <span className="shrink-0 text-sm text-muted">{amount(m.qty, m.baseUnit)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}
