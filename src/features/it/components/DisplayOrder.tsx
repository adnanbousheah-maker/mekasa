"use client";

import { useState, useTransition } from "react";
import { setDisplayOrderAction, type DisplayList } from "../actions";

type Item = { id: string; name: string; sub: string | null };

const small =
  "flex h-11 min-w-11 items-center justify-center rounded-xl border border-line-strong bg-surface px-3 text-sm font-semibold disabled:opacity-30";

/** ترتيب القائمة: أسهم للخطوة، و"انقل" ثم "حطّه هون" للمسافة البعيدة. كل حركة بتنحفظ فوراً. */
export function DisplayOrder({ list, items }: { list: DisplayList; items: Item[] }) {
  const [order, setOrder] = useState(items);
  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<{ kind: "saved" | "error"; text: string } | null>(null);
  const [isSaving, startTransition] = useTransition();

  const save = (next: Item[]) => {
    const before = order;
    setOrder(next);
    setPicked(null);
    startTransition(async () => {
      const result = await setDisplayOrderAction(
        list,
        next.map((i) => i.id),
      );
      if (result.status === "error") {
        setOrder(before);
        setStatus({ kind: "error", text: result.message });
      } else setStatus({ kind: "saved", text: "انحفظ الترتيب" });
    });
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to > from ? to - 1 : to, 0, item!);
    save(next);
  };
  const swap = (i: number, j: number) => {
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j]!, next[i]!];
    save(next);
  };
  const pickedIndex = picked ? order.findIndex((i) => i.id === picked) : -1;
  const pickedItem = pickedIndex >= 0 ? order[pickedIndex] : null;

  return (
    <div className="flex flex-col gap-3">
      <p role="status" aria-live="polite" className="min-h-6 text-sm">
        {isSaving ? (
          <span className="text-muted">عم يحفظ…</span>
        ) : pickedItem ? (
          <span className="font-semibold">
            اختار وين تحط «{pickedItem.name}»: اكبس «حطّه هون» عند الصنف اللي بدك ياه يجي قبله.
          </span>
        ) : status ? (
          <span className={status.kind === "error" ? "text-danger-text" : "text-ok-text"}>{status.text}</span>
        ) : (
          <span className="text-muted">
            الأسهم بتحرّك خطوة. للمسافة البعيدة اكبس «انقل» وبعدين «حطّه هون».
          </span>
        )}
      </p>
      <ol aria-label="الترتيب" className="flex flex-col gap-2">
        {order.map((item, index) => {
          const isPicked = item.id === picked;
          return (
            <li
              key={item.id}
              className={`flex items-center gap-2 rounded-xl border bg-surface p-2 ${isPicked ? "border-ink" : "border-line"}`}
            >
              <span className="w-7 shrink-0 text-center text-sm text-muted tabular-nums">{index + 1}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold" dir="auto">
                  {item.name}
                </span>
                {item.sub && (
                  <span className="truncate text-xs text-muted" dir="auto">
                    {item.sub}
                  </span>
                )}
              </span>
              {pickedItem && !isPicked ? (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => move(pickedIndex, index)}
                  className={`${small} border-ink`}
                >
                  حطّه هون
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    aria-label={`طلّع ${item.name} لفوق`}
                    disabled={isSaving || index === 0}
                    onClick={() => swap(index, index - 1)}
                    className={small}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`نزّل ${item.name} لتحت`}
                    disabled={isSaving || index === order.length - 1}
                    onClick={() => swap(index, index + 1)}
                    className={small}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-pressed={isPicked}
                    disabled={isSaving}
                    onClick={() => setPicked(isPicked ? null : item.id)}
                    className={`${small} ${isPicked ? "bg-ink text-white" : ""}`}
                  >
                    {isPicked ? "إلغاء" : "انقل"}
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {pickedItem && pickedIndex !== order.length - 1 && (
        <button
          type="button"
          disabled={isSaving}
          onClick={() => move(pickedIndex, order.length)}
          className="h-12 rounded-xl border border-ink font-semibold"
        >
          حطّه بالآخر
        </button>
      )}
    </div>
  );
}
