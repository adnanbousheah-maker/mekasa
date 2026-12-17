"use client";

import { useId, useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { guardNetwork } from "@/lib/network";
import { voidDocumentAction } from "../actions";
import type { VoidKind } from "../queries";

/**
 * زر إلغاء مستند (تسجيل إنتاج، إخراج ما انستلم، جرد، تالف): نافذة تأكيد فيها شو رح يصير،
 * وخانة السبب إذا لازم. قاعدة البيانات بتفحص الصلاحية والوقت.
 */
export function VoidButton({
  kind,
  id,
  label,
  title,
  explanation,
  needsReason = true,
  size = "small",
}: {
  kind: VoidKind | "waste";
  id: string;
  label: string;
  title: string;
  explanation: string;
  needsReason?: boolean;
  size?: "small" | "large";
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  const reasonId = useId();
  const ready = !needsReason || reason.trim().length >= 3;

  const confirm = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await voidDocumentAction({ kind, id, reason: needsReason ? reason : undefined });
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
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className={
          size === "large"
            ? "h-12 rounded-xl border border-danger-line px-4 font-semibold text-danger-text"
            : "h-10 rounded-[10px] border border-danger-line px-3.5 text-sm font-semibold text-danger-text"
        }
      >
        {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}>
        <p className="text-[15px]">{explanation}</p>
        {needsReason && (
          <div className="mt-4 flex flex-col gap-1.5">
            <label htmlFor={reasonId} className="text-sm font-semibold">
              السبب
            </label>
            <textarea
              id={reasonId}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              rows={2}
              className="rounded-xl border border-line-strong bg-surface px-3 py-2 text-[15px]"
            />
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger-text">
            {error}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isSaving || !ready}
            onClick={confirm}
            className="h-12 rounded-xl bg-danger font-semibold text-white disabled:opacity-50"
          >
            {isSaving ? "لحظة…" : "الغِه"}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-12 rounded-xl border border-line-strong font-semibold"
          >
            رجوع
          </button>
        </div>
      </Dialog>
    </>
  );
}
