"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { markRequestOutAction } from "../actions";
import { guardNetwork } from "@/lib/network";

/**
 * مسؤول المصنع بيطلّع الطلبية كلها (أو الباقي منها) بكبسة: إخراج حقيقي من الأقدم، والفرع بيستلم فوراً.
 * IT بيطفي الزر من /admin/it.
 */
export function MarkRequestOutButton({ requestId, branchName }: { requestId: string; branchName: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const mark = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await markRequestOutAction(requestId);
        if (result.status === "error") setError(result.message);
        else setOpen(false);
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
        className="flex h-12 items-center justify-center rounded-xl border border-line-strong text-[15px]"
      >
        تم إخراج الطلبية
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`طلبية ${branchName} طلعت؟`}>
        <p className="mb-4 text-[15px]">
          كل الطلبية بتطلع زي ما انطلبت، من الدفعة الأقدم، وبتنقص من ستوك المصنع. الفرع بيشوفها فوراً
          وبيستلمها.
        </p>
        {error && (
          <p role="alert" className="mb-3 text-sm text-danger-text">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={mark}
            className="flex h-12 items-center justify-center rounded-xl bg-ink font-semibold text-white disabled:opacity-40"
          >
            {isSaving ? "لحظة…" : "أيوا، طلعت"}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-12 items-center justify-center rounded-xl border border-line-strong"
          >
            رجوع
          </button>
        </div>
      </Dialog>
    </>
  );
}
