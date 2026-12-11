"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { FixedFooter } from "@/components/ui/FixedFooter";
import { amount, daysLeftLabel } from "@/features/raw/logic";
import { guardNetwork } from "@/lib/network";
import { createPurchaseRequestAction } from "../actions";
import { isShortage, suggestOrder, type Pack } from "../logic";

export interface RequestMaterial {
  id: string;
  name: string;
  baseUnit: string;
  qty: number;
  minQty: number;
  daysLeft: number | null;
  belowMin: boolean;
  onTheWay: number;
  requested: number;
  packs: Pack[];
}

type Pick = { unitId: string | null; qty: string; urgent: boolean };

const toNumber = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));
const chip = (on: boolean) =>
  `h-11 rounded-full px-4 text-sm ${on ? "border-2 border-ink bg-quiet font-semibold" : "border border-line-strong bg-surface"}`;

/**
 * أمين المستودع بيطلب شراء من المشتريات (11 ديسمبر). النواقص فوق ومختارة لحالها بالكمية المقترحة
 * (الحد الأدنى × 2 − الموجود − اللي بالطريق، بتعبئة كاملة)، والباقي تحت بكبسة.
 */
export function PurchaseRequestForm({ materials }: { materials: RequestMaterial[] }) {
  const router = useRouter();
  const short = useMemo(() => materials.filter((m) => isShortage(m)), [materials]);
  const rest = useMemo(() => materials.filter((m) => !isShortage(m)), [materials]);
  const [picks, setPicks] = useState<Record<string, Pick>>(() => {
    const init: Record<string, Pick> = {};
    for (const m of short) {
      // اللي عليه طلب أو أمر بالطريق بيكفي ما بينختار لحاله
      const s = suggestOrder(m, m.packs);
      if (s && m.requested === 0) init[m.id] = { unitId: s.unitId, qty: String(s.qty), urgent: false };
    }
    return init;
  });
  const [note, setNote] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const chosen = Object.entries(picks);
  const valid = chosen.length > 0 && chosen.every(([, p]) => toNumber(p.qty) > 0);

  const toggle = (m: RequestMaterial) =>
    setPicks((all) => {
      const next = { ...all };
      if (next[m.id]) delete next[m.id];
      else {
        const s = suggestOrder(m, m.packs);
        next[m.id] = {
          unitId: s?.unitId ?? m.packs.at(-1)?.id ?? null,
          qty: String(s?.qty ?? 1),
          urgent: false,
        };
      }
      return next;
    });
  const update = (id: string, patch: Partial<Pick>) =>
    setPicks((all) => ({ ...all, [id]: { ...all[id], ...patch } }));

  const submit = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await createPurchaseRequestAction({
          lines: chosen.map(([materialId, p]) => ({
            materialId,
            unitId: p.unitId,
            qty: toNumber(p.qty),
            urgent: p.urgent,
          })),
          note,
        });
        if (result.status === "error") setError(result.message);
        else router.replace("/factory/raw/purchase?sent=1");
      }, setError),
    );

  const row = (m: RequestMaterial) => {
    const p = picks[m.id];
    const unit = p ? (m.packs.find((u) => u.id === p.unitId) ?? null) : null;
    const days = daysLeftLabel(m.daysLeft);
    return (
      <li
        key={m.id}
        aria-label={m.name}
        className={`flex flex-col gap-2.5 rounded-2xl bg-surface p-3.5 ${p ? "border-2 border-ink" : "border border-line"}`}
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={!!p}
          onClick={() => toggle(m)}
          className="flex min-h-12 items-center gap-3 text-start"
        >
          <span
            aria-hidden
            className={`flex size-7 shrink-0 items-center justify-center rounded-lg border-2 ${p ? "border-ink bg-ink text-white" : "border-line-strong"}`}
          >
            {p ? "✓" : ""}
          </span>
          <span className="flex grow flex-col">
            <span className="text-[17px] font-semibold">{m.name}</span>
            <span className={`text-[13px] ${m.belowMin ? "text-danger-text" : "text-muted"}`}>
              الموجود {amount(m.qty, m.baseUnit)} · الأدنى {amount(m.minQty, m.baseUnit)}
              {days ? ` · بيكفي ${days}` : ""}
            </span>
            {(m.onTheWay > 0 || m.requested > 0) && (
              <span className="text-[13px] text-info-text">
                {m.onTheWay > 0 ? `بالطريق ${amount(m.onTheWay, m.baseUnit)}` : ""}
                {m.onTheWay > 0 && m.requested > 0 ? " · " : ""}
                {m.requested > 0 ? `انطلب قبل ${amount(m.requested, m.baseUnit)}` : ""}
              </span>
            )}
          </span>
        </button>
        {p && (
          <>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`وحدة ${m.name}`}>
              {m.packs.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  role="radio"
                  aria-checked={p.unitId === u.id}
                  onClick={() => update(m.id, { unitId: u.id })}
                  className={chip(p.unitId === u.id)}
                >
                  {u.name} ({amount(u.factor, m.baseUnit)})
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={p.unitId === null}
                onClick={() => update(m.id, { unitId: null })}
                className={chip(p.unitId === null)}
              >
                {m.baseUnit}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                inputMode="decimal"
                aria-label={`كمية ${m.name}`}
                value={p.qty}
                onFocus={(e) => e.target.select()}
                onChange={(e) => update(m.id, { qty: e.target.value })}
                className="h-12 w-24 rounded-xl border border-line-strong text-center text-xl font-bold"
              />
              <span className="text-sm text-muted">
                = {amount((toNumber(p.qty) || 0) * (unit?.factor ?? 1), m.baseUnit)}
              </span>
              <button
                type="button"
                aria-pressed={p.urgent}
                onClick={() => update(m.id, { urgent: !p.urgent })}
                className={`ms-auto h-11 rounded-full px-4 text-sm font-semibold ${p.urgent ? "bg-danger text-white" : "border border-line-strong"}`}
              >
                {p.urgent ? "⚠️ عاجل" : "عاجل؟"}
              </button>
            </div>
          </>
        )}
      </li>
    );
  };

  return (
    <div className="flex grow flex-col gap-4">
      <section aria-label="النواقص" className="flex flex-col gap-2.5">
        <h2 className="text-[17px] font-bold">
          {short.length > 0 ? `النواقص (${short.length})` : "ما في نواقص هلا"}
        </h2>
        <ul className="flex flex-col gap-2.5">{short.map(row)}</ul>
      </section>
      {showAll ? (
        <section aria-label="باقي المواد" className="flex flex-col gap-2.5">
          <h2 className="text-[17px] font-bold">باقي المواد</h2>
          <ul className="flex flex-col gap-2.5">{rest.map(row)}</ul>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="flex h-14 items-center justify-center rounded-[14px] border-2 border-dashed border-line-strong text-[17px] font-semibold"
        >
          + مادة ثانية مش ناقصة
        </button>
      )}
      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-semibold">ملاحظة للمشتريات (اختياري)</span>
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
          onClick={submit}
          className="flex h-14 w-full items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white disabled:opacity-40"
        >
          {isSaving
            ? "لحظة…"
            : chosen.length === 0
              ? "اختار المواد"
              : `ابعت للمشتريات (${chosen.length === 1 ? "مادة وحدة" : `${chosen.length} مواد`})`}
        </button>
      </FixedFooter>
    </div>
  );
}
