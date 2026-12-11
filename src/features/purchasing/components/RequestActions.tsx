"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { guardNetwork } from "@/lib/network";
import { declinePurchaseRequestAction, markPurchaseRequestSeenAction } from "../actions";

/** المشتريات على طلب المستودع: شفته، اعمل أمر شراء، ارفض مع سبب. */
export function RequestActions({ id, seen, canOrder }: { id: string; seen: boolean; canOrder: boolean }) {
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const run = (task: () => Promise<{ status: string; message?: string }>, after?: () => void) =>
    startTransition(() =>
      guardNetwork(async () => {
        setError(null);
        const result = await task();
        if (result.status === "error") setError(result.message ?? null);
        else after?.();
      }, setError),
    );

  return (
    <div className="flex flex-col gap-2">
      {error && !declining && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-center text-sm text-danger-text">
          {error}
        </p>
      )}
      {canOrder && (
        <Link
          href={`/purchasing/orders/new?request=${id}`}
          className="flex h-14 items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white"
        >
          اعمل أمر شراء
        </Link>
      )}
      <div className="grid grid-cols-2 gap-2">
        {!seen && (
          <button
            type="button"
            disabled={isSaving}
            onClick={() => run(() => markPurchaseRequestSeenAction(id))}
            className="h-12 rounded-xl border border-line-strong font-semibold disabled:opacity-40"
          >
            ✓ شفته
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setError(null);
            setDeclining(true);
          }}
          className={`h-12 rounded-xl border border-danger-line font-semibold text-danger-text ${seen ? "col-span-2" : ""}`}
        >
          ارفض
        </button>
      </div>
      <Dialog open={declining} onClose={() => setDeclining(false)} title="رفض طلب الشراء">
        <label className="flex flex-col gap-1.5">
          <span className="text-[15px]">ليش؟ (بيوصل لأمين المستودع)</span>
          <textarea
            value={reason}
            maxLength={300}
            rows={3}
            onChange={(e) => setReason(e.target.value)}
            placeholder="مثلاً: في عنا كفاية لآخر الأسبوع"
            className="rounded-xl border border-line-strong bg-surface p-3"
          />
        </label>
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger-text">
            {error}
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            disabled={isSaving || reason.trim().length < 3}
            onClick={() =>
              run(
                () => declinePurchaseRequestAction(id, reason),
                () => setDeclining(false),
              )
            }
            className="h-12 rounded-xl bg-danger font-semibold text-white disabled:opacity-40"
          >
            ارفض الطلب
          </button>
          <button
            type="button"
            onClick={() => setDeclining(false)}
            className="h-12 rounded-xl border border-line-strong font-semibold"
          >
            رجوع
          </button>
        </div>
      </Dialog>
    </div>
  );
}
