"use client";

import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { ProductName } from "@/components/ui/ProductName";
import { guardNetwork } from "@/lib/network";
import { decideDifferenceAction, reopenDifferenceAction, type DifferenceDecision } from "../actions";
import type { DifferenceItem } from "../differences";

type Branch = { id: string; name: string };

const small = "h-11 rounded-[10px] px-3.5 text-sm font-semibold disabled:opacity-40";

/** فروقات الاستلام مع قرار لكل صنف (27 ديسمبر): وين راح الفرق، مش بس "تالف". */
export function DifferenceList({
  items,
  branches,
  editor,
  // بصفحة متابعة اليوم في أكثر من فرع، فبنكتب اسمه
  showRoute = false,
}: {
  items: DifferenceItem[];
  branches: Branch[];
  editor: boolean;
  showRoute?: boolean;
}) {
  const [picked, setPicked] = useState<DifferenceItem | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // كل فتحة فورم جديد، بدون اختيار الفتحة اللي قبل
  const [opened, setOpened] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  const undecided = items.filter((i) => i.decision === null);

  const approveAll = () =>
    startTransition(() =>
      guardNetwork(async () => {
        for (const { lineId } of undecided) {
          const result = await decideDifferenceAction({ lineId, decision: "resolved" });
          if (result.status === "error") return setError(result.message);
        }
        setError(null);
      }, setError),
    );
  const reopen = (lineId: string) =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await reopenDifferenceAction(lineId);
        setError(result.status === "error" ? result.message : null);
      }, setError),
    );

  return (
    <section aria-label="فروقات الاستلام" className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {items.map((i) => (
          <li
            key={i.lineId}
            className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2.5 ${i.decision === null ? "border-danger-line bg-danger-soft" : "border-line bg-surface"}`}
          >
            <span className="flex min-w-0 grow basis-52 flex-col">
              <span className="font-semibold">
                <ProductName name={i.productName} />
                {showRoute && <span className="font-normal text-muted"> · {i.toName}</span>}
              </span>
              <span className="text-[13px]">
                طلع {i.sent}، وصل {i.got} ·{" "}
                <span className="font-semibold text-danger-text">
                  {i.short ? "ناقص" : "زايد"} {i.diff}
                </span>
              </span>
              {i.branchNote && <span className="text-[13px] text-muted">ملاحظة الفرع: {i.branchNote}</span>}
              {i.decision && (
                <span className="text-[13px] text-ok-text">
                  ✓ {i.decision}
                  {i.decisionNote ? ` · ${i.decisionNote}` : ""}
                </span>
              )}
            </span>
            {editor &&
              (i.decision === null ? (
                <button
                  type="button"
                  disabled={isSaving}
                  aria-label={`قرّر على فرق ${i.productName}${showRoute ? ` ${i.toName}` : ""}`}
                  onClick={() => {
                    setPicked(i);
                    setOpened((n) => n + 1);
                    setIsOpen(true);
                  }}
                  className={`${small} bg-ink text-white`}
                >
                  وين راح الفرق؟
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSaving}
                  aria-label={`رجّع القرار على ${i.productName}${showRoute ? ` ${i.toName}` : ""}`}
                  onClick={() => reopen(i.lineId)}
                  className={`${small} border border-line-strong bg-surface`}
                >
                  رجّع القرار
                </button>
              ))}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
      {editor && undecided.length > 1 && (
        <button
          type="button"
          disabled={isSaving}
          onClick={approveAll}
          className={`${small} self-start border border-line-strong bg-surface`}
        >
          اعتمد كل الفروقات ({undecided.length}) بدون تغيير الستوك
        </button>
      )}
      <Dialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title={picked ? `فرق ${picked.productName}` : "فرق الاستلام"}
      >
        {picked && (
          <DecisionForm
            key={opened}
            item={picked}
            branches={branches.filter((b) => b.id !== picked.toId && b.id !== picked.fromId)}
            onDone={() => setIsOpen(false)}
          />
        )}
      </Dialog>
    </section>
  );
}

function DecisionForm({
  item,
  branches,
  onDone,
}: {
  item: DifferenceItem;
  branches: Branch[];
  onDone: () => void;
}) {
  const [decision, setDecision] = useState<DifferenceDecision | null>(null);
  const [branchId, setBranchId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  const { short, fromName, toName, diff } = item;
  const branchName = branches.find((b) => b.id === branchId)?.name;

  const options: { value: DifferenceDecision; label: string; effect: string }[] = [
    {
      value: "other_branch",
      label: short ? "استلمها فرع ثاني" : "جاي من حصة فرع ثاني",
      effect: branchName
        ? short
          ? `${diff} بتنضاف لستوك ${branchName}. إذا ${branchName} سجّلها أصلاً "وصل زيادة" ما بتنحسب مرتين.`
          : `${diff} بتنخصم من ستوك ${branchName}. إذا انسجلت عنده "ناقص" أصلاً ما بتنخصم مرتين.`
        : "اختار الفرع",
    },
    {
      value: "not_sent",
      label: short ? `ما طلعت من ${fromName} (نسيوها)` : `طلعت زيادة من ${fromName}`,
      effect: item.isSauce
        ? "الصوصات ما إلها ستوك بالمصنع، فالقرار بينسجل بس."
        : `${diff} ${short ? "بترجع لستوك" : "بتنخصم من ستوك"} ${fromName}.`,
    },
    ...(short
      ? [
          {
            value: "waste" as const,
            label: "انكسرت أو تلفت بالطريق",
            effect: `بتنسجل تالف على الفرق. ستوك ${toName} ما بيتغير لأنها ما وصلته.`,
          },
        ]
      : []),
    { value: "resolved", label: "اعتمد الفرق بس", effect: "بتنشال من «لازم تتصرف» بدون تغيير الستوك." },
  ];
  const shown = item.isReturn
    ? options.filter((o) => o.value === "waste" || o.value === "resolved")
    : options;

  const save = () =>
    startTransition(() =>
      guardNetwork(async () => {
        if (!decision) return setError("اختار وين راح الفرق");
        const result = await decideDifferenceAction({
          lineId: item.lineId,
          decision,
          branchId: decision === "other_branch" ? (branchId ?? undefined) : undefined,
          note,
        });
        if (result.status === "error") return setError(result.message);
        setError(null);
        onDone();
      }, setError),
    );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        {toName}: طلع {item.sent}، وصل {item.got}، {short ? "ناقص" : "زايد"} {diff}.
      </p>
      <div role="radiogroup" aria-label="وين راح الفرق؟" className="flex flex-col gap-2">
        {shown.map((o) => (
          <div
            key={o.value}
            className={`rounded-xl border ${decision === o.value ? "border-ink bg-quiet" : "border-line-strong"}`}
          >
            <button
              type="button"
              role="radio"
              aria-checked={decision === o.value}
              onClick={() => {
                setDecision(o.value);
                setError(null);
              }}
              className="flex min-h-12 w-full items-center px-3 py-2 text-start text-[15px] font-semibold"
            >
              {o.label}
            </button>
            {decision === o.value && (
              <div className="flex flex-col gap-2 px-3 pb-3">
                {o.value === "other_branch" && (
                  <div className="flex flex-wrap gap-2">
                    {branches.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        aria-pressed={branchId === b.id}
                        onClick={() => setBranchId(b.id)}
                        className={`h-12 grow rounded-xl px-4 font-semibold ${branchId === b.id ? "bg-ink text-white" : "border border-line-strong bg-surface"}`}
                      >
                        {b.name}
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-[13px] text-muted">{o.effect}</p>
              </div>
            )}
          </div>
        ))}
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">ملاحظة (اختياري)</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder="مثلاً: حكيت مع ياسين وأكدلي"
          className="h-12 rounded-xl border border-line-strong bg-surface px-3 outline-none focus:border-ink"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={isSaving || !decision || (decision === "other_branch" && !branchId)}
        onClick={save}
        className="h-12 rounded-xl bg-ink font-semibold text-white disabled:opacity-40"
      >
        {isSaving ? "لحظة…" : "احفظ القرار"}
      </button>
    </div>
  );
}
