"use client";

import Link from "next/link";
import { useState } from "react";
import { FixedFooter } from "@/components/ui/FixedFooter";
import { amount, daysLeftLabel } from "@/features/raw/logic";
import { formatDateTime } from "@/lib/time";
import { isShortage } from "../logic";
import type { PurchaseMaterial } from "../queries";

/** النواقص (أو كل المواد): بتعلّم على كذا مادة وبتعمل منهم أمر شراء. */
export function ShortageList({ materials, canOrder }: { materials: PurchaseMaterial[]; canOrder: boolean }) {
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <>
      <ul className="flex flex-col gap-2.5">
        {materials.map((m) => {
          const on = picked.includes(m.id);
          const short = isShortage(m);
          const days = daysLeftLabel(m.daysLeft);
          return (
            <li key={m.id} aria-label={m.name}>
              <button
                type="button"
                role={canOrder ? "checkbox" : undefined}
                aria-checked={canOrder ? on : undefined}
                disabled={!canOrder}
                onClick={() => toggle(m.id)}
                className={`flex w-full items-start gap-3 rounded-2xl bg-surface p-3.5 text-start ${on ? "border-2 border-ink" : short ? "border-2 border-warn-edge" : "border border-line"}`}
              >
                {canOrder && (
                  <span
                    aria-hidden
                    className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border-2 ${on ? "border-ink bg-ink text-white" : "border-line-strong"}`}
                  >
                    {on ? "✓" : ""}
                  </span>
                )}
                <span className="flex grow flex-col gap-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[17px] font-semibold">{m.name}</span>
                    {days && (
                      <span
                        className={`shrink-0 text-sm font-bold ${m.daysLeft !== null && m.daysLeft <= 3 ? "text-danger-text" : "text-muted"}`}
                      >
                        بيكفي {days}
                      </span>
                    )}
                  </span>
                  <span className={`text-sm ${m.belowMin ? "text-danger-text" : "text-muted"}`}>
                    الموجود {amount(m.qty, m.baseUnit)} · الأدنى {amount(m.minQty, m.baseUnit)}
                  </span>
                  {(m.onTheWay > 0 || m.requested > 0) && (
                    <span className="flex flex-wrap gap-1.5 text-xs">
                      {m.onTheWay > 0 && (
                        <span className="rounded-full bg-info-soft px-2.5 py-1 font-semibold text-info-text">
                          بالطريق {amount(m.onTheWay, m.baseUnit)}
                        </span>
                      )}
                      {m.requested > 0 && (
                        <span
                          className={`rounded-full px-2.5 py-1 font-semibold ${m.requestedUrgent ? "bg-danger-soft text-danger-text" : "bg-warn-soft text-warn-text"}`}
                        >
                          {m.requestedUrgent ? "⚠️ " : ""}مطلوبة من المستودع {amount(m.requested, m.baseUnit)}
                        </span>
                      )}
                    </span>
                  )}
                  {m.lastSupplier && (
                    <span className="text-xs text-muted">
                      آخر مورد: {m.lastSupplier}
                      {m.lastReceivedAt ? ` · ${formatDateTime(new Date(m.lastReceivedAt))}` : ""}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {canOrder && picked.length > 0 && (
        <FixedFooter>
          <Link
            href={`/purchasing/orders/new?m=${picked.join(",")}`}
            className="flex h-14 w-full items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white"
          >
            اعمل أمر شراء ({picked.length === 1 ? "مادة وحدة" : `${picked.length} مواد`})
          </Link>
        </FixedFooter>
      )}
    </>
  );
}
