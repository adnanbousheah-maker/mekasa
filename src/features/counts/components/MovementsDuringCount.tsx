"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { formatClock } from "@/lib/time";
import { formatQuantity } from "@/lib/units";
import { movementsDuringCountAction, type MovementDuringCount } from "../actions";

const TYPE_LABEL: Record<MovementDuringCount["type"], string> = {
  receipt_in: "استلام",
  waste: "تالف",
  production: "إنتاج",
  dispatch_out: "طلع",
  return_to_stock: "رجع للستوك",
  admin_correction: "تصحيح",
};

export type DuringItem = { id: string; nameEn: string; piecesPerCake: number | null; unit?: string | null };

type Summary = { productId: string; type: MovementDuringCount["type"]; qtyPieces: number; at: string };

/** مجموع كل صنف ونوع حركة (الإخراج بالمصنع بيطلع سطر لكل دفعة). */
function summarize(moves: MovementDuringCount[]): Summary[] {
  const map = new Map<string, Summary>();
  for (const m of moves) {
    const key = `${m.productId}:${m.type}`;
    const old = map.get(key);
    if (old) map.set(key, { ...old, qtyPieces: old.qtyPieces + m.qtyPieces, at: m.at });
    else map.set(key, { ...m });
  }
  return [...map.values()].filter((s) => s.qtyPieces !== 0);
}

/**
 * قبل تأكيد الجرد: إذا صار حركات بالموقع بعد ما بلّش (استلام، تالف، إخراج…) منسأل إذا انعدّت،
 * لأن المتوقع على وقت البداية وإلا بتنحسب مرتين. `check` بترجّع true إذا لازم نستنى الجواب.
 */
export function useMovementsDuringCount(items: DuringItem[], place: "staff" | "packaging" = "staff") {
  const [moves, setMoves] = useState<Summary[]>([]);
  const byId = new Map(items.map((i) => [i.id, i]));

  const check = async (startedAt: string): Promise<boolean> => {
    const found = summarize(
      (await movementsDuringCountAction(startedAt, place)).filter((m) => byId.has(m.productId)),
    );
    setMoves(found);
    return found.length > 0;
  };

  const dialog = (isSaving: boolean, answer: (countAtSubmit: boolean) => void) => (
    <Dialog open={moves.length > 0} onClose={() => setMoves([])} title="صار حركات وانت بتجرد">
      <p className="text-[15px]">بعد ما بلّشت الجرد انسجّل:</p>
      <ul className="mt-2 flex max-h-48 flex-col gap-1 overflow-y-auto text-sm">
        {moves.map((m) => {
          const item = byId.get(m.productId)!;
          return (
            <li key={`${m.productId}:${m.type}`}>
              {TYPE_LABEL[m.type]} <b dir="auto">{item.nameEn}</b>{" "}
              {formatQuantity(Math.abs(m.qtyPieces), item.piecesPerCake, item.unit)}{" "}
              <span className="text-muted">· {formatClock(new Date(m.at))}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[15px] font-semibold">الأرقام اللي كتبتها بعد هالحركات؟</p>
      <div className="mt-4 grid grid-cols-1 gap-2">
        <button
          type="button"
          disabled={isSaving}
          onClick={() => {
            setMoves([]);
            answer(true);
          }}
          className="h-12 rounded-xl bg-ink font-semibold text-white"
        >
          آه، عدّيت بعدها
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => {
            setMoves([]);
            answer(false);
          }}
          className="h-12 rounded-xl border border-line-strong font-semibold"
        >
          لا، عدّيت قبلها
        </button>
      </div>
    </Dialog>
  );

  return { check, dialog };
}
