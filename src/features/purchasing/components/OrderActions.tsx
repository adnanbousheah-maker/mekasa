"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { guardNetwork } from "@/lib/network";
import { cancelPurchaseOrderAction, closePurchaseOrderAction, sendPurchaseOrderAction } from "../actions";
import type { OrderStatus } from "../logic";

type Ask = "cancel" | "close" | null;

/**
 * أزرار أمر الشراء حسب حالته: المسودة (عدّل، ابعت، الغِ)، والمفتوح (شارك للمورد، سكّر الباقي، الغِ).
 * "شارك للمورد" بيفتح مشاركة الجوال (واتساب وغيره) بنص جاهز، بدون أي خدمة خارجية.
 */
export function OrderActions({
  id,
  status,
  shareText,
  hasReceipts,
}: {
  id: string;
  status: OrderStatus;
  shareText: string;
  hasReceipts: boolean;
}) {
  const [ask, setAsk] = useState<Ask>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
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

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ text: shareText });
        return;
      }
    } catch {
      // المشاركة انلغت: ما في شي نعمله
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank", "noopener");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const open = status === "sent" || status === "partly_received";
  const canCancel = status === "draft" || (status === "sent" && !hasReceipts);

  return (
    <div className="flex flex-col gap-2">
      {error && !ask && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-center text-sm text-danger-text">
          {error}
        </p>
      )}
      {status === "draft" && (
        <>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => run(() => sendPurchaseOrderAction(id))}
            className="flex h-14 items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white disabled:opacity-40"
          >
            {isSaving ? "لحظة…" : "ابعت للمورد"}
          </button>
          <p className="text-center text-[13px] text-muted">
            بعد الإرسال الأمر ما بيتعدّل، وأمين المستودع بيشوفه وبيستلم عليه.
          </p>
          <Link
            href={`/purchasing/orders/${id}/edit`}
            className="flex h-12 items-center justify-center rounded-xl border border-line-strong font-semibold"
          >
            عدّل المسودة
          </Link>
        </>
      )}
      {(open || status === "draft") && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={share}
            className="h-12 rounded-xl border border-ok bg-ok-soft font-semibold text-ok-text"
          >
            شارك للمورد
          </button>
          <button
            type="button"
            onClick={copy}
            className="h-12 rounded-xl border border-line-strong font-semibold"
          >
            {copied ? "✓ انسخ" : "انسخ النص"}
          </button>
        </div>
      )}
      {open && (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setAsk("close");
          }}
          className="h-12 rounded-xl border border-line-strong font-semibold"
        >
          سكّر الباقي (ما رح يوصل)
        </button>
      )}
      {canCancel && (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setAsk("cancel");
          }}
          className="h-12 rounded-xl border border-danger-line font-semibold text-danger-text"
        >
          الغِ الأمر
        </button>
      )}
      <Dialog
        open={ask !== null}
        onClose={() => setAsk(null)}
        title={ask === "close" ? "تسكير الباقي" : "إلغاء أمر الشراء"}
      >
        {(ask === "close" || status !== "draft") && (
          <label className="flex flex-col gap-1.5">
            <span className="text-[15px]">السبب</span>
            <textarea
              value={reason}
              maxLength={300}
              rows={3}
              onChange={(e) => setReason(e.target.value)}
              placeholder={ask === "close" ? "مثلاً: المورد ما عنده الباقي" : "مثلاً: طلبنا من مورد ثاني"}
              className="rounded-xl border border-line-strong bg-surface p-3"
            />
          </label>
        )}
        {ask === "cancel" && status === "draft" && <p className="text-[15px]">المسودة رح تنلغى.</p>}
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger-text">
            {error}
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            disabled={isSaving || (status !== "draft" && reason.trim().length < 3)}
            onClick={() =>
              run(
                () =>
                  ask === "close"
                    ? closePurchaseOrderAction(id, reason)
                    : cancelPurchaseOrderAction(id, reason),
                () => setAsk(null),
              )
            }
            className="h-12 rounded-xl bg-danger font-semibold text-white disabled:opacity-40"
          >
            {ask === "close" ? "سكّر الأمر" : "الغِ الأمر"}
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
