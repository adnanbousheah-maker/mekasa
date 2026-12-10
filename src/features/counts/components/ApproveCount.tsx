"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { approveCountAction } from "../actions";
import { guardNetwork } from "@/lib/network";

/** "اعتمد الفرق": الأدمن اتأكد إنه الفرق حقيقي، فالتنبيه بينشال (الستوك ما بيتغير). */
export function ApproveCount({ countId }: { countId: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const save = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await approveCountAction(countId, note);
        if (result.status === "error") setError(result.message);
        else setOpen(false);
      }, setError),
    );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-12 self-start rounded-xl bg-ink px-5 font-semibold text-white"
      >
        اعتمد الفرق
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="اعتمد فرق الجرد">
        <p className="mb-3 text-sm text-muted">
          يعني اتأكدت إنه الفرق حقيقي. الأرقام والستوك ما بيتغيروا، بس التنبيه بينشال من &quot;لازم
          تتصرف&quot; وبينسجل إنك اعتمدته.
        </p>
        <label className="mb-4 flex flex-col gap-1">
          <span className="text-sm">ملاحظة (اختياري)</span>
          <input
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثلاً: اتأكدنا، في كيك ما انسجل إنتاجه"
            className="h-11 rounded-xl border border-line-strong bg-surface px-3 outline-none focus:border-ink"
          />
        </label>
        {error && (
          <p role="alert" className="mb-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger-text">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={save}
            className="h-12 rounded-xl bg-ink font-semibold text-white disabled:opacity-40"
          >
            {isSaving ? "لحظة…" : "أيوا، اعتمده"}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-12 rounded-xl border border-line-strong"
          >
            رجوع
          </button>
        </div>
      </Dialog>
    </>
  );
}
