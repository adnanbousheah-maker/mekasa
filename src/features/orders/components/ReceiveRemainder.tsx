"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { receiveRemainderAction } from "../actions";
import { guardNetwork } from "@/lib/network";

const field =
  "h-12 rounded-xl border border-line-strong bg-surface px-3 text-center text-lg font-bold outline-none focus:border-ink";
const toInt = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))) || 0;

/**
 * الفرع: "وصل الباقي" (7 ديسمبر). الإخراج وصل ناقص، وبعدين الناقص وصل (مثلاً مع السائق بعدين):
 * الموظف بيكتب اللي وصل (معبّى بالناقص كله) وبينضاف للاستلام.
 */
export function ReceiveRemainder({
  lineId,
  productName,
  piecesPerCake,
  missingPieces,
  missingLabel,
  unit,
}: {
  lineId: string;
  productName: string;
  // فاضي = الصنف بالقطعة (أو باللتر/بالحبة) بس
  piecesPerCake: number | null;
  missingPieces: number;
  missingLabel: string;
  unit: string;
}) {
  const piecesOnly = piecesPerCake === null;
  const full = () =>
    piecesOnly
      ? { cakes: "0", pieces: String(missingPieces) }
      : {
          cakes: String(Math.floor(missingPieces / piecesPerCake)),
          pieces: String(missingPieces % piecesPerCake),
        };
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(full);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const save = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await receiveRemainderAction({
          lineId,
          wholeCakes: piecesOnly ? 0 : toInt(value.cakes),
          loosePieces: toInt(value.pieces),
        });
        if (result.status === "error") setError(result.message);
        else {
          setError(null);
          setOpen(false);
        }
      }, setError),
    );

  return (
    <>
      <button
        type="button"
        aria-label={`وصل الباقي من ${productName}`}
        onClick={() => {
          setValue(full());
          setError(null);
          setOpen(true);
        }}
        className="h-10 rounded-[10px] border border-line-strong bg-surface px-3 text-xs font-semibold"
      >
        وصل الباقي
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`وصل الباقي: ${productName}`}>
        <div className="flex flex-col gap-3">
          <p className="text-[15px]">
            الناقص <b>{missingLabel}</b>. اكتب قديش وصل هلا.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {!piecesOnly && (
              <label className="flex flex-col gap-1">
                <span className="text-sm font-semibold">كيكات</span>
                <input
                  inputMode="numeric"
                  aria-label={`${productName} كيكات`}
                  value={value.cakes}
                  onChange={(e) => setValue((v) => ({ ...v, cakes: e.target.value }))}
                  className={field}
                />
              </label>
            )}
            <label className={`flex flex-col gap-1 ${piecesOnly ? "col-span-2" : ""}`}>
              <span className="text-sm font-semibold">{piecesOnly ? unit : "قطع"}</span>
              <input
                inputMode="numeric"
                aria-label={`${productName} ${piecesOnly ? unit : "قطع"}`}
                value={value.pieces}
                onChange={(e) => setValue((v) => ({ ...v, pieces: e.target.value }))}
                className={field}
              />
            </label>
          </div>
          {error && (
            <p
              role="alert"
              className="rounded-xl bg-danger-soft px-3 py-2 text-center text-sm text-danger-text"
            >
              {error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-12 rounded-xl border border-line-strong font-semibold"
            >
              رجوع
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={save}
              className="h-12 rounded-xl bg-ink font-semibold text-white disabled:opacity-40"
            >
              {isSaving ? "لحظة…" : "سجّل اللي وصل"}
            </button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
