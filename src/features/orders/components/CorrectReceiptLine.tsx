"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { formatQuantity } from "@/lib/units";
import { correctReceiptLineAction } from "../actions";
import { guardNetwork } from "@/lib/network";

const field = "h-11 rounded-xl border border-line-strong bg-surface px-3 outline-none focus:border-ink";
const toInt = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))) || 0;

/** الأدمن: تصحيح اللي وصل بسطر استلام (مثلاً الفرع سجّل صفر وهو استلم)، بسبب إجباري. */
export function CorrectReceiptLine({
  lineId,
  productName,
  piecesPerCake,
  sentPieces,
  received,
}: {
  lineId: string;
  productName: string;
  piecesPerCake: number | null;
  sentPieces: number;
  received: { wholeCakes: number; loosePieces: number; qtyPieces: number };
}) {
  const piecesOnly = piecesPerCake === null;
  const [open, setOpen] = useState(false);
  const [cakes, setCakes] = useState(String(received.wholeCakes));
  const [pieces, setPieces] = useState(String(received.loosePieces));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const save = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await correctReceiptLineAction({
          lineId,
          wholeCakes: piecesOnly ? 0 : toInt(cakes),
          loosePieces: toInt(pieces),
          reason,
        });
        if (result.status === "error") setError(result.message);
        else {
          setError(null);
          setReason("");
          setOpen(false);
        }
      }, setError),
    );

  return (
    <>
      <button
        type="button"
        aria-label={`صحّح اللي وصل من ${productName}`}
        onClick={() => {
          setCakes(String(received.wholeCakes));
          setPieces(String(received.loosePieces));
          setError(null);
          setOpen(true);
        }}
        className="h-9 rounded-[10px] border border-line-strong px-3 text-xs font-semibold"
      >
        صحّح
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`صحّح الاستلام: ${productName}`}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            طلع {formatQuantity(sentPieces, piecesPerCake)} وانسجّل إنه وصل{" "}
            {formatQuantity(received.qtyPieces, piecesPerCake)}. اكتب اللي وصل فعلاً. ستوك الفرع بيتصحح من وقت
            الاستلام، والرقم القديم بيضل بسجل التعديلات.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {!piecesOnly && (
              <label className="flex flex-col gap-1">
                <span className="text-sm font-semibold">كيكات</span>
                <input
                  inputMode="numeric"
                  value={cakes}
                  onChange={(e) => setCakes(e.target.value)}
                  className={field}
                />
              </label>
            )}
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">{piecesOnly ? "العدد" : "قطع"}</span>
              <input
                inputMode="numeric"
                value={pieces}
                onChange={(e) => setPieces(e.target.value)}
                className={field}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">السبب</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثلاً: الفرع استلمهم وسجّل صفر بالغلط"
              maxLength={300}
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
            disabled={isSaving}
            onClick={save}
            className="h-12 rounded-xl bg-ink font-semibold text-white disabled:opacity-40"
          >
            احفظ التصحيح
          </button>
        </div>
      </Dialog>
    </>
  );
}
