"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { guardNetwork } from "@/lib/network";

/**
 * زر بيفتح نافذة تأكيد ("أيوا … / رجوع") وبينفّذ عملية سيرفر وحدة. الخطأ بيطلع جوا النافذة،
 * والنجاح بيسكّرها. مستعمل لأزرار الطلبات اللي بتحتاج تأكيد قبل ما تتنفذ.
 */
export function ConfirmButton({
  label,
  title,
  children,
  confirmLabel,
  action,
}: {
  label: string;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  action: () => Promise<{ status: string; message?: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const confirm = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await action();
        if (result.status === "error") setError(result.message ?? null);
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
        {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}>
        <p className="mb-4 text-[15px]">{children}</p>
        {error && (
          <p role="alert" className="mb-3 text-sm text-danger-text">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={confirm}
            className="flex h-12 items-center justify-center rounded-xl bg-ink font-semibold text-white disabled:opacity-40"
          >
            {isSaving ? "لحظة…" : confirmLabel}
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
