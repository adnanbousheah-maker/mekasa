"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { guardNetwork } from "@/lib/network";
import { cancelPurchaseOrderAction, closePurchaseOrderAction } from "../actions";
import type { OrderStatus } from "../logic";

type Ask = "cancel" | "close" | null;

/** أزرار الشراء المفتوح: سكّر الباقي (ما رح يوصل)، أو الغِ (انسجّل غلط وما وصل منه شي). */
export function OrderActions({
  id,
  status,
  hasReceipts,
}: {
  id: string;
  status: OrderStatus;
  hasReceipts: boolean;
}) {
  const [ask, setAsk] = useState<Ask>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const open = status === "sent" || status === "partly_received";
  const canCancel = status === "sent" && !hasReceipts;
  if (!open) return null;

  const submit = () =>
    startTransition(() =>
      guardNetwork(async () => {
        setError(null);
        const result =
          ask === "close"
            ? await closePurchaseOrderAction(id, reason)
            : await cancelPurchaseOrderAction(id, reason);
        if (result.status === "error") setError(result.message);
        else setAsk(null);
      }, setError),
    );

  const openAsk = (a: Ask) => {
    setError(null);
    setReason("");
    setAsk(a);
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => openAsk("close")}
        className="h-12 rounded-xl border border-line-strong font-semibold"
      >
        سكّر الباقي (ما رح يوصل)
      </button>
      {canCancel && (
        <button
          type="button"
          onClick={() => openAsk("cancel")}
          className="h-12 rounded-xl border border-danger-line font-semibold text-danger-text"
        >
          الغِ الشراء (انسجّل غلط)
        </button>
      )}
      <Dialog
        open={ask !== null}
        onClose={() => setAsk(null)}
        title={ask === "close" ? "تسكير الباقي" : "إلغاء الشراء"}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-[15px]">السبب</span>
          <textarea
            value={reason}
            maxLength={300}
            rows={3}
            onChange={(e) => setReason(e.target.value)}
            placeholder={ask === "close" ? "مثلاً: الباقي ما إجا" : "مثلاً: انسجّل مرتين"}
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
            onClick={submit}
            className="h-12 rounded-xl bg-danger font-semibold text-white disabled:opacity-40"
          >
            {ask === "close" ? "سكّر الباقي" : "الغِ الشراء"}
          </button>
          <button
            type="button"
            onClick={() => setAsk(null)}
            className="h-12 rounded-xl border border-line-strong font-semibold"
          >
            رجوع
          </button>
        </div>
      </Dialog>
    </div>
  );
}
