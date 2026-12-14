"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { ProductName } from "@/components/ui/ProductName";
import { QuantityField } from "@/components/ui/QuantityField";
import { DraftNotice } from "@/features/counts/components/DraftNotice";
import { useCountDraft } from "@/features/counts/draft";
import { useMovementsDuringCount } from "@/features/counts/components/MovementsDuringCount";
import { submitPackagingCountAction, submitSauceCountAction } from "../actions";
import { FixedFooter } from "@/components/ui/FixedFooter";
import { guardNetwork } from "@/lib/network";
import { useSubmitKey } from "@/lib/submit-key";
import { SAUCE_UNIT } from "@/lib/units";

type Item = { id: string; nameEn: string; unit?: string | null };

const VARIANTS = {
  packaging: {
    submit: submitPackagingCountAction,
    doneHref: "/packaging?counted=1",
    missingTitle: "في مواد ما عدّيتها",
    missingText: "(يعني ما في منها بالمستودع)",
    unit: "حبة",
  },
  sauce: {
    submit: submitSauceCountAction,
    doneHref: "/count/sauces?saved=1",
    missingTitle: "في صوصات ما عدّيتها",
    missingText: "(يعني ما في منها عندك)",
    unit: SAUCE_UNIT,
  },
} as const;

/** جرد بالحبة (مستودع التغليف، أو الصوصات): اللي ما انعدّ بينحسب صفر، فبنحذّر قبل التأكيد. */
export function PackagingCountForm({
  items,
  startedAt,
  variant = "packaging",
}: {
  items: Item[];
  startedAt: string;
  variant?: keyof typeof VARIANTS;
}) {
  const text = VARIANTS[variant];
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [counted, setCounted] = useState<Set<string>>(new Set());
  const [askMissing, setAskMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  const submitKey = useSubmitKey();
  const snapshot = useMemo(() => ({ qty, counted: [...counted] }), [qty, counted]);
  const draft = useCountDraft(
    variant,
    snapshot,
    (saved) => {
      const ids = new Set(items.map((i) => i.id));
      setQty(Object.fromEntries(Object.entries(saved.qty).filter(([id]) => ids.has(id))));
      setCounted(new Set(saved.counted.filter((id) => ids.has(id))));
    },
    startedAt,
  );

  const set = (id: string, value: number) => {
    setQty((q) => ({ ...q, [id]: value }));
    setCounted((c) => new Set(c).add(id));
  };
  const notCounted = items.filter((i) => !counted.has(i.id));

  const during = useMovementsDuringCount(
    items.map((i) => ({ ...i, piecesPerCake: null, unit: i.unit ?? text.unit })),
    variant === "packaging" ? "packaging" : "staff",
  );

  const save = () =>
    startTransition(() =>
      guardNetwork(async () => {
        setAskMissing(false);
        if (!(await during.check(draft.startedAt))) await send(false);
      }, setError),
    );

  const answer = (countAtSubmit: boolean) =>
    startTransition(() => guardNetwork(() => send(countAtSubmit), setError));

  const send = async (countAtSubmit: boolean) => {
    const result = await text.submit(
      {
        startedAt: draft.startedAt,
        countAtSubmit,
        lines: items.map((i) => ({ productId: i.id, qty: qty[i.id] ?? 0 })),
      },
      submitKey.key,
    );
    if (result.status === "error") setError(result.message);
    else {
      draft.clear();
      router.replace(text.doneHref);
    }
  };

  return (
    <>
      {draft.restored && (
        <DraftNotice
          onDiscard={() => {
            draft.discard();
            setQty({});
            setCounted(new Set());
          }}
        />
      )}
      <ul className="flex flex-col gap-2.5">
        {items.map((i) => {
          const done = counted.has(i.id);
          return (
            <li
              key={i.id}
              className={`flex flex-col gap-2 rounded-2xl bg-surface p-3 ${done ? "border border-ok" : "border border-line"}`}
            >
              <div className="flex items-center justify-between gap-3">
                <ProductName name={i.nameEn} className="text-[17px] font-semibold" />
                <QuantityField
                  label={`عدد ${i.nameEn}`}
                  value={qty[i.id] ?? 0}
                  onChange={(v) => set(i.id, v)}
                />
              </div>
              {done ? (
                <span className="self-start rounded-[10px] bg-ok-soft px-2.5 py-0.5 text-xs font-semibold text-ok-text">
                  ✓ انعدّ
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => set(i.id, 0)}
                  aria-label={`ما في ${i.nameEn}`}
                  className="h-12 self-start rounded-xl border border-line-strong px-3 text-sm"
                >
                  ما في منه
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <FixedFooter>
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-3 py-2 text-center text-sm text-danger-text"
          >
            {error}
          </p>
        )}
        <strong
          className={`text-center text-sm ${notCounted.length > 0 ? "text-warn-text" : "text-ok-text"}`}
        >
          عدّيت {items.length - notCounted.length} من {items.length}
        </strong>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => (notCounted.length > 0 ? setAskMissing(true) : save())}
          className="h-14 rounded-[14px] bg-ink text-lg font-semibold text-white disabled:opacity-40"
        >
          {isSaving ? "لحظة…" : "تأكيد الجرد"}
        </button>
      </FixedFooter>

      <Dialog open={askMissing} onClose={() => setAskMissing(false)} title={text.missingTitle}>
        <p className="mb-2 text-[15px]">
          رح تنحسب <strong>صفر</strong> {text.missingText}:
        </p>
        <p dir="auto" className="mb-4 max-h-40 overflow-y-auto text-sm text-muted">
          {notCounted.map((i) => i.nameEn).join("، ")}
        </p>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setAskMissing(false)}
            className="h-14 rounded-[14px] bg-ink text-lg font-semibold text-white"
          >
            ارجع وعدّهم
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={save}
            className="h-12 rounded-xl border border-line-strong disabled:opacity-50"
          >
            {isSaving ? "لحظة…" : "أكيد، ما في منهم"}
          </button>
        </div>
      </Dialog>
      {during.dialog(isSaving, answer)}
    </>
  );
}
