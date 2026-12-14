"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { FixedFooter } from "@/components/ui/FixedFooter";
import { amount } from "@/features/raw/logic";
import { guardNetwork } from "@/lib/network";
import { useSubmitKey } from "@/lib/submit-key";
import { recordPurchaseAction } from "../actions";
import { isShortage, money } from "../logic";
import type { PurchaseMaterial } from "../queries";

export interface PurchaseDraftLine {
  materialId: string;
  unitId: string | null;
  qty: number;
}

type Line = { key: number; materialId: string; unitId: string | null; qty: string; price: string };

const toNumber = (v: string) =>
  Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace("٫", "."));
const chip = (on: boolean) =>
  `h-11 rounded-full px-4 text-sm ${on ? "border-2 border-ink bg-quiet font-semibold" : "border border-line-strong bg-surface"}`;

/** المشتريات بيسجّل شو اشترى: كل مادة بتعبئتها وكميتها وسعر الوحدة، ويوم الشراء. */
export function PurchaseForm({
  materials,
  today,
  initial,
}: {
  materials: PurchaseMaterial[];
  today: string;
  initial: PurchaseDraftLine[];
}) {
  const router = useRouter();
  const byId = new Map(materials.map((m) => [m.id, m]));
  const [lines, setLines] = useState<Line[]>(() =>
    initial
      .filter((l) => byId.has(l.materialId))
      .map((l, i) => ({ key: i, materialId: l.materialId, unitId: l.unitId, qty: String(l.qty), price: "" })),
  );
  const [boughtOn, setBoughtOn] = useState(today);
  const [note, setNote] = useState("");
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  const submitKey = useSubmitKey();

  const used = new Set(lines.map((l) => l.materialId));
  const add = (id: string) => {
    const m = byId.get(id);
    const pack = m ? [...m.packs].sort((a, b) => b.factor - a.factor)[0] : undefined;
    setLines((ls) => [
      ...ls,
      { key: Date.now(), materialId: id, unitId: pack?.id ?? null, qty: "1", price: "" },
    ]);
    setPicking(false);
    setSearch("");
  };
  const update = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const missingPrice = lines.some((l) => !(toNumber(l.price) > 0));
  const valid = !!boughtOn && lines.length > 0 && lines.every((l) => toNumber(l.qty) > 0) && !missingPrice;
  const total = lines.reduce((sum, l) => sum + (toNumber(l.qty) || 0) * (toNumber(l.price) || 0), 0);

  const save = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await recordPurchaseAction(
          {
            boughtOn,
            note,
            lines: lines.map((l) => ({
              materialId: l.materialId,
              unitId: l.unitId,
              qty: toNumber(l.qty),
              unitPrice: toNumber(l.price),
            })),
          },
          submitKey.key,
        );
        if (result.status === "error") setError(result.message);
        else router.replace(`/purchasing/orders/${result.id}?saved=1`);
      }, setError),
    );

  const choices = materials.filter(
    (m) =>
      !used.has(m.id) &&
      (!search.trim() || m.name.includes(search.trim()) || m.code?.includes(search.trim().toUpperCase())),
  );

  return (
    <div className="flex grow flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-semibold">يوم الشراء</span>
        <input
          type="date"
          value={boughtOn}
          max={today}
          onChange={(e) => setBoughtOn(e.target.value)}
          className="h-12 rounded-xl border border-line-strong bg-surface px-3"
        />
      </label>

      <ul className="flex flex-col gap-3" aria-label="المواد">
        {lines.map((l) => {
          const m = byId.get(l.materialId)!;
          const unit = m.packs.find((u) => u.id === l.unitId) ?? null;
          const qty = toNumber(l.qty) || 0;
          const unitLabel = unit?.name ?? m.baseUnit;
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
                  </span>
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
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-muted">الكمية ({unitLabel})</span>
                  <input
                    inputMode="decimal"
                    aria-label={`كمية ${m.name}`}
                    value={l.qty}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => update(l.key, { qty: e.target.value })}
                    className="h-12 rounded-xl border border-line-strong text-center text-xl font-bold"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-muted">سعر الـ{unitLabel} (دينار)</span>
                  <input
                    inputMode="decimal"
                    aria-label={`سعر ${m.name}`}
                    value={l.price}
                    placeholder="0.000"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => update(l.key, { price: e.target.value })}
                    className={`h-12 rounded-xl border text-center text-xl font-bold ${toNumber(l.price) > 0 ? "border-line-strong" : "border-warn-line"}`}
                  />
                </label>
              </div>
              <span className="text-sm text-muted">
                = {amount(qty * (unit?.factor ?? 1), m.baseUnit)}
                {toNumber(l.price) > 0 ? ` · ${money(qty * toNumber(l.price))}` : ""}
              </span>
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
        <span className="text-[15px] font-semibold">ملاحظة (اختياري)</span>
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
        {lines.length > 0 && !missingPrice && (
          <p className="text-center text-[15px] font-semibold">المجموع {money(total)}</p>
        )}
        <button
          type="button"
          disabled={isSaving || !valid}
          onClick={save}
          className="flex h-14 w-full items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white disabled:opacity-40"
        >
          {isSaving ? "لحظة…" : lines.length > 0 && missingPrice ? "اكتب سعر كل مادة" : "سجّل الشراء"}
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
