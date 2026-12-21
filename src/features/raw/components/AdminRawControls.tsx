"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import {
  addUnitAction,
  createMaterialAction,
  setBranchOrderUnitAction,
  setMaterialPriceAction,
  setUnitActiveAction,
  updateUnitAction,
} from "../actions";
import { amount, formatJod } from "../logic";
import { guardNetwork } from "@/lib/network";

const field = "h-11 rounded-xl border border-line-strong bg-surface px-3 outline-none focus:border-ink";

export function NewMaterialButton() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [baseUnit, setBaseUnit] = useState("كيلو");
  const [minQty, setMinQty] = useState("0");
  const [unitName, setUnitName] = useState("");
  const [unitFactor, setUnitFactor] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const save = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await createMaterialAction({
          name,
          baseUnit,
          minQty: Number(minQty) || 0,
          unitName,
          unitFactor: unitFactor ? Number(unitFactor) : null,
        });
        if (result.status === "error") setError(result.message);
        else {
          setOpen(false);
          setName("");
          setUnitName("");
          setUnitFactor("");
          setError(null);
        }
      }, setError),
    );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-10 rounded-[10px] bg-ink px-4 text-sm font-semibold text-white"
      >
        + مادة جديدة
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="مادة جديدة">
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">الاسم</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={field} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">الوحدة الأساسية</span>
              <input
                value={baseUnit}
                onChange={(e) => setBaseUnit(e.target.value)}
                maxLength={20}
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">الحد الأدنى</span>
              <input
                inputMode="decimal"
                value={minQty}
                onChange={(e) => setMinQty(e.target.value)}
                className={field}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">وحدة ثانية (اختياري)</span>
              <input
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                placeholder="كيس"
                maxLength={20}
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">بتساوي كم {baseUnit || "وحدة"}</span>
              <input
                inputMode="decimal"
                value={unitFactor}
                onChange={(e) => setUnitFactor(e.target.value)}
                placeholder="25"
                className={field}
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger-text">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={isSaving}
            onClick={save}
            className="h-12 rounded-xl bg-ink font-semibold text-white disabled:opacity-40"
          >
            {isSaving ? "لحظة…" : "أضف المادة"}
          </button>
        </div>
      </Dialog>
    </>
  );
}

export function AddUnit({ materialId, baseUnit }: { materialId: string; baseUnit: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [factor, setFactor] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs text-muted underline">
        + وحدة
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <input
        aria-label="اسم الوحدة"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="كرتونة"
        className="h-8 w-20 rounded-lg border border-line-strong px-2 text-xs"
      />
      <span className="text-xs">=</span>
      <input
        aria-label="بتساوي"
        inputMode="decimal"
        value={factor}
        onChange={(e) => setFactor(e.target.value)}
        className="h-8 w-14 rounded-lg border border-line-strong px-2 text-xs"
      />
      <span className="text-xs">{baseUnit}</span>
      <button
        type="button"
        disabled={isSaving}
        onClick={() =>
          startTransition(() =>
            guardNetwork(async () => {
              const result = await addUnitAction(materialId, name, Number(factor));
              if (result.status === "error") setError(result.message);
              else setOpen(false);
            }, setError),
          )
        }
        className="h-8 rounded-lg bg-ink px-2 text-xs text-white"
      >
        حفظ
      </button>
      {error && (
        <span role="alert" className="text-xs text-danger-text">
          {error}
        </span>
      )}
    </span>
  );
}

/** تعبئة موجودة: عرض، وللأدمن "عدّل" (الاسم والحجم) و"شيل". */
export function UnitEditor({
  unit,
  baseUnit,
  label,
  editable,
}: {
  unit: { id: string; name: string; factor: number };
  baseUnit: string;
  label: string;
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(unit.name);
  const [factor, setFactor] = useState(String(unit.factor));
  const [reason, setReason] = useState("");
  const [scaleMin, setScaleMin] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  const newFactor = Number(factor.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));
  const sizeChanged = Number.isFinite(newFactor) && newFactor > 0 && newFactor !== unit.factor;

  const run = (action: () => Promise<{ status: string; message?: string }>) =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await action();
        if (result.status === "error") setError(result.message ?? "ما انحفظ");
        else {
          setError(null);
          setOpen(false);
        }
      }, setError),
    );

  if (!open) {
    return (
      <span className="inline-flex items-center gap-2">
        <span>{label}</span>
        {editable && (
          <button
            type="button"
            onClick={() => {
              setName(unit.name);
              setFactor(String(unit.factor));
              setReason("");
              setScaleMin(true);
              setOpen(true);
            }}
            aria-label={`عدّل ${unit.name}`}
            className="text-xs text-muted underline"
          >
            عدّل
          </button>
        )}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <span className="inline-flex flex-wrap items-center justify-center gap-1">
        <input
          aria-label="اسم الوحدة"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          className="h-8 w-20 rounded-lg border border-line-strong px-2 text-xs"
        />
        <span className="text-xs">=</span>
        <input
          aria-label="بتساوي"
          inputMode="decimal"
          value={factor}
          onChange={(e) => setFactor(e.target.value)}
          className="h-8 w-14 rounded-lg border border-line-strong px-2 text-xs"
        />
        <span className="text-xs">{baseUnit}</span>
      </span>
      {sizeChanged && (
        <span className="flex max-w-64 flex-col gap-1 rounded-lg bg-warn-soft p-2 text-start text-xs">
          <span>
            الجرودات القديمة اللي انعدّت بـ{unit.name} رح تنحسب من جديد بنفس العدد ({unit.factor} ←{" "}
            {newFactor} {baseUnit})، والموجود هلا بيتغيّر حسب آخر جرد.
          </span>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">السبب</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={200}
              className="h-8 rounded-lg border border-line-strong bg-surface px-2"
            />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={scaleMin} onChange={(e) => setScaleMin(e.target.checked)} />
            الحد الأدنى بنفس عدد التعبئات
          </label>
        </span>
      )}
      <span className="inline-flex flex-wrap items-center justify-center gap-1">
        <button
          type="button"
          disabled={isSaving || (sizeChanged && reason.trim().length < 3)}
          onClick={() =>
            run(() =>
              updateUnitAction(unit.id, name, newFactor, sizeChanged ? { reason, scaleMin } : undefined),
            )
          }
          className="h-8 rounded-lg bg-ink px-3 text-xs text-white disabled:opacity-40"
        >
          حفظ
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => run(() => setUnitActiveAction(unit.id, false))}
          className="h-8 rounded-lg border border-danger-text px-3 text-xs text-danger-text disabled:opacity-40"
        >
          شيل الوحدة
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => {
            setError(null);
            setOpen(false);
          }}
          className="h-8 rounded-lg px-2 text-xs text-muted underline"
        >
          إلغاء
        </button>
      </span>
      {error && (
        <span role="alert" className="text-xs text-danger-text">
          {error}
        </span>
      )}
    </span>
  );
}

/** الأدمن: الفروع بتطلب المادة بالوحدة الأساسية أو بتعبئة (مثلاً الحليب السائل بالكرتونة). */
export function BranchOrderUnitSelect({
  materialId,
  materialName,
  baseUnit,
  units,
  initial,
}: {
  materialId: string;
  materialName: string;
  baseUnit: string;
  units: { id: string; name: string; factor: number }[];
  initial: string | null;
}) {
  const [value, setValue] = useState(initial ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  return (
    <span className="flex flex-col items-center gap-1">
      <select
        aria-label={`${materialName} بتنطلب بـ`}
        value={value}
        disabled={isSaving}
        onChange={(e) => {
          const next = e.target.value;
          setValue(next);
          setError(null);
          startTransition(() =>
            guardNetwork(async () => {
              const result = await setBranchOrderUnitAction(materialId, next || null);
              if (result.status === "error") {
                setError(result.message);
                setValue(initial ?? "");
              }
            }, setError),
          );
        }}
        className="h-9 rounded-lg border border-line-strong bg-surface px-2 text-[13px]"
      >
        <option value="">بالـ{baseUnit}</option>
        {units.map((u) => (
          <option key={u.id} value={u.id}>
            بالـ{u.name} ({amount(u.factor, baseUnit)})
          </option>
        ))}
      </select>
      {error && <span className="text-[12px] text-danger-text">{error}</span>}
    </span>
  );
}

/**
 * سعر المادة (الأدمن): الرقم بالدينار وشو بيمثّل (التعبئة أو الوحدة الأساسية).
 * بينحفظ لما تطلع من الخانة أو تكبس Enter، أو لما تغيّر التعبئة وفي سعر مكتوب.
 */
export function PriceEditor({
  materialId,
  materialName,
  baseUnit,
  units,
  initial,
}: {
  materialId: string;
  materialName: string;
  baseUnit: string;
  units: { id: string; name: string; factor: number }[];
  initial: { unitId: string | null; price: number } | null;
}) {
  const startUnit = initial ? (initial.unitId ?? "") : (units[0]?.id ?? "");
  const startPrice = initial ? String(initial.price) : "";
  const [unit, setUnit] = useState(startUnit);
  const [price, setPrice] = useState(startPrice);
  const [saved, setSaved] = useState({ unit: startUnit, price: startPrice });
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [isSaving, startTransition] = useTransition();

  const save = (nextUnit: string, nextPrice: string) => {
    if (nextPrice.trim() === "") return;
    if (nextUnit === saved.unit && nextPrice.trim() === saved.price.trim()) return;
    startTransition(() =>
      guardNetwork(
        async () => {
          const result = await setMaterialPriceAction(materialId, nextUnit || null, nextPrice);
          if (result.status === "error") setMessage({ tone: "error", text: result.message });
          else {
            setSaved({ unit: nextUnit, price: nextPrice });
            setMessage({ tone: "ok", text: "انحفظ" });
          }
        },
        (text) => setMessage({ tone: "error", text }),
      ),
    );
  };

  const factor = unit ? (units.find((u) => u.id === unit)?.factor ?? 1) : 1;
  const n = Number(price.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));
  const perBase = price.trim() !== "" && Number.isFinite(n) && factor > 0 ? n / factor : null;
  const invalid = message?.tone === "error";
  return (
    <span className="inline-flex flex-col items-center gap-0.5">
      <span className="inline-flex items-center gap-1">
        <input
          type="text"
          inputMode="decimal"
          dir="ltr"
          aria-label={`سعر ${materialName} بالدينار`}
          aria-invalid={invalid || undefined}
          placeholder="—"
          value={price}
          disabled={isSaving}
          onChange={(e) => {
            setPrice(e.target.value);
            setMessage(null);
          }}
          onBlur={() => save(unit, price)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className={`h-9 w-20 rounded-lg border bg-surface px-2 text-center text-sm font-semibold outline-none focus:border-ink disabled:opacity-60 ${invalid ? "border-danger" : "border-line-strong"}`}
        />
        <span className="text-xs text-muted">د لل</span>
        <select
          aria-label={`سعر ${materialName} لكل`}
          value={unit}
          disabled={isSaving}
          onChange={(e) => {
            setUnit(e.target.value);
            setMessage(null);
            save(e.target.value, price);
          }}
          className="h-9 rounded-lg border border-line-strong bg-surface px-1.5 text-[13px]"
        >
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({amount(u.factor, baseUnit)})
            </option>
          ))}
          <option value="">{baseUnit}</option>
        </select>
      </span>
      {message ? (
        <span
          role={invalid ? "alert" : "status"}
          className={`text-[11px] ${invalid ? "text-danger-text" : "text-ok-text"}`}
        >
          {message.text}
        </span>
      ) : (
        perBase !== null &&
        unit !== "" && (
          <span className="text-[11px] text-muted">
            {formatJod(perBase)} لل{baseUnit}
          </span>
        )
      )}
    </span>
  );
}
