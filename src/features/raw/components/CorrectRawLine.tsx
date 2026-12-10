"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { correctRawCountLineAction } from "../actions";
import { amount } from "../logic";
import type { RawCountLineRow } from "../queries";
import { guardNetwork } from "@/lib/network";

const field = "h-12 rounded-xl border border-line-strong bg-surface px-3 outline-none focus:border-ink";
const toNumber = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)));

/** الأدمن بيصحّح سطر بجرد مواد مؤكد (الكمية والوحدة) بسبب إجباري. */
export function CorrectRawLine({ line }: { line: RawCountLineRow }) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(String(line.multiUnit ? line.qtyBase : line.enteredQty));
  const [unitId, setUnitId] = useState(line.multiUnit ? "" : (line.unitId ?? ""));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  const factor = line.units.find((u) => u.id === unitId)?.factor ?? 1;
  const n = toNumber(qty);

  const save = () =>
    startTransition(() =>
      guardNetwork(async () => {
        if (!Number.isFinite(n)) {
          setError("اكتب رقم");
          return;
        }
        const result = await correctRawCountLineAction({
          lineId: line.id,
          unitId: unitId || null,
          qty: n,
          reason,
        });
        if (result.status === "error") setError(result.message);
        else {
          setOpen(false);
          setReason("");
          setError(null);
        }
      }, setError),
    );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-10 rounded-xl border border-line-strong px-3 text-sm"
        aria-label={`صحّح ${line.materialName}`}
      >
        صحّح
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`تصحيح ${line.materialName}`}>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm">
              الكمية
              <input
                inputMode="decimal"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                aria-label="الكمية"
                className={`${field} text-center text-lg font-bold`}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              الوحدة
              <select
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                aria-label="الوحدة"
                className={field}
              >
                <option value="">{line.baseUnit}</option>
                {line.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({amount(u.factor, line.baseUnit)})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-sm text-muted">
            كان {amount(line.qtyBase, line.baseUnit)} · بيصير{" "}
            <strong>{Number.isFinite(n) ? amount(n * factor, line.baseUnit) : "—"}</strong>
          </p>
          <label className="flex flex-col gap-1 text-sm">
            السبب (إجباري)
            <input
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثلاً: كانت 4 علب مش 4 كراتين"
              aria-label="السبب"
              className={field}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-danger-text">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={isSaving || reason.trim().length < 3}
            onClick={save}
            className="h-12 rounded-xl bg-ink font-semibold text-white disabled:opacity-40"
          >
            {isSaving ? "لحظة…" : "احفظ التصحيح"}
          </button>
          <p className="text-[13px] text-muted">
            التصحيح بينسجل باسمك بسجل التعديلات مع القيمة القديمة. الستوك الحالي بيضل متل آخر جرد، والاستهلاك
            بينحسب من جديد.
          </p>
        </div>
      </Dialog>
    </>
  );
}
