"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { ProductName } from "@/components/ui/ProductName";
import { Stepper } from "@/components/ui/Stepper";
import { batchLabel } from "@/lib/batch-label";
import { formatQuantity, formatQuantityCompact, SAUCE_UNIT, wholeLabel } from "@/lib/units";
import { dispatchRoundAction } from "../actions";
import { RequestLetters } from "./RequestLetters";
import { asWholeCakes, fairAllocate, type BatchPick } from "../logic";
import type { FactoryBatchStock, RequestDoc } from "../queries";
import { FixedFooter } from "@/components/ui/FixedFooter";
import { ShortStockNotice } from "./ShortStockNotice";
import { guardNetwork } from "@/lib/network";
import { useSubmitKey } from "@/lib/submit-key";

type Qty = { wholeCakes: number; loosePieces: number };
// أصناف ممكن المصنع يضيفها على طلب ما طلبها (2 ديسمبر)
export type RoundProduct = {
  id: string;
  nameEn: string;
  piecesPerCake: number | null;
  kind: string;
  unit: string | null;
  wholeUnit: string | null;
};
type RoundLine =
  RequestDoc["lines"][number] | (Omit<RequestDoc["lines"][number], "lineId"> & { lineId: null });
const keyOf = (requestId: string, productId: string) => `${requestId}:${productId}`;

/** توزيع اليوم: كل طلبات الفروع مع بعض، والدفعات القديمة بتتوزع على الكل حسب الطلب. */
export function RoundForm({
  requests,
  batches,
  sizes,
  sauces = [],
  cakesOnly = false,
  allowShort = false,
  catalog = [],
}: {
  requests: RequestDoc[];
  catalog?: RoundProduct[];
  batches: FactoryBatchStock[];
  // إعداد الأدمن: المصنع بيطلّع كيكات كاملة بس (بدون خانة قطع)
  cakesOnly?: boolean;
  // عدد القطع بالكيكة هلا (نفس اللي dispatch_round بتحسب فيه)، مش وقت الطلب
  sizes: Record<string, number | null>;
  // الصوصات بتطلع باللتر، بدون دفعات
  sauces?: string[];
  // إعداد: المصنع بيطلّع حتى لو الستوك ما بيكفي (الناقص من دفعة اليوم)
  allowShort?: boolean;
}) {
  const isSauce = (productId: string) => sauces.includes(productId);
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, Qty>>(() =>
    Object.fromEntries(
      requests.flatMap((r) =>
        r.lines.map((l) => [
          keyOf(r.id, l.productId),
          cakesOnly
            ? asWholeCakes(l, l.productId in sizes ? sizes[l.productId] : l.piecesPerCake)
            : { wholeCakes: l.wholeCakes, loosePieces: l.loosePieces },
        ]),
      ),
    ),
  );
  const [drivers, setDrivers] = useState<Record<string, string>>({});
  // أصناف انضافت على كل طلب (ما كانت مطلوبة)
  const [extras, setExtras] = useState<Record<string, string[]>>({});
  const [addingFor, setAddingFor] = useState<string | null>(null);
  const linesOf = (r: RequestDoc): RoundLine[] => [
    ...r.lines,
    ...(extras[r.id] ?? []).flatMap((id) => {
      const p = catalog.find((c) => c.id === id);
      if (!p) return [];
      return [
        {
          lineId: null,
          productId: p.id,
          productName: p.nameEn,
          kind: p.kind as RequestDoc["lines"][number]["kind"],
          unit: p.unit,
          wholeUnit: p.wholeUnit,
          piecesPerCake: p.piecesPerCake,
          wholeCakes: 0,
          loosePieces: 0,
          qtyPieces: 0,
          suggestedPieces: null,
          dispatchedPieces: 0,
        },
      ];
    }),
  ];
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  const submitKey = useSubmitKey();
  const [reviewing, setReviewing] = useState(false);

  const piecesOf = (key: string, ppc: number | null) =>
    (qty[key]?.wholeCakes ?? 0) * (ppc ?? 0) + (qty[key]?.loosePieces ?? 0);

  // لكل صنف: التوزيع على كل الطلبات
  const productIds = [...new Set(requests.flatMap((r) => linesOf(r).map((l) => l.productId)))];
  const allocation = new Map<string, BatchPick[]>();
  const short = new Map<string, number>();
  for (const productId of productIds.filter((id) => !isSauce(id))) {
    const ppc = productId in sizes ? sizes[productId] : null;
    const productBatches = batches.filter((b) => b.productId === productId);
    const { byLine, short: missing } = fairAllocate(
      productBatches,
      requests
        .filter((r) => linesOf(r).some((l) => l.productId === productId))
        .map((r) => ({ key: keyOf(r.id, productId), qty: piecesOf(keyOf(r.id, productId), ppc) })),
      ppc,
    );
    byLine.forEach((v, k) => allocation.set(k, v));
    if (missing > 0) short.set(productId, missing);
  }
  const shelfOf = (productId: string) => batches.find((b) => b.productId === productId)?.shelfLifeDays ?? 7;

  const confirm = () =>
    startTransition(() =>
      guardNetwork(async () => {
        setError(null);
        setReviewing(false);
        const result = await dispatchRoundAction(
          requests.map((r) => ({
            requestId: r.id,
            driverName: drivers[r.id] ?? "",
            lines: linesOf(r).map((l) => ({
              productId: l.productId,
              requestLineId: l.lineId,
              wholeCakes: l.piecesPerCake === null ? 0 : (qty[keyOf(r.id, l.productId)]?.wholeCakes ?? 0),
              loosePieces: qty[keyOf(r.id, l.productId)]?.loosePieces ?? 0,
            })),
          })),
          submitKey.key,
        );
        if (result.status === "error") setError(result.message);
        else router.replace("/factory/requests");
      }, setError),
    );

  return (
    <>
      <p className="text-[13px] leading-relaxed text-muted">
        القديم بيتوزع على كل الفروع حسب طلبها، بدل ما أول فرع ياخذه كله. غيّر الكميات براحتك، والتوزيع بيتحدث.
      </p>
      <ul className="flex flex-col gap-3">
        {requests.map((r) => (
          <li
            key={r.id}
            aria-label={`توزيع فرع ${r.fromName}`}
            className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4"
          >
            <span className="text-[17px] font-bold">فرع {r.fromName}</span>
            <RequestLetters letters={r.letters} />
            <label className="flex flex-col gap-1">
              <span className="text-sm text-muted">اسم السائق</span>
              <input
                value={drivers[r.id] ?? ""}
                maxLength={60}
                onChange={(e) => setDrivers((d) => ({ ...d, [r.id]: e.target.value }))}
                aria-label={`اسم السائق لفرع ${r.fromName}`}
                placeholder="مثلاً: أبو محمد"
                className="h-12 rounded-xl border border-line-strong bg-surface px-3 text-base"
              />
            </label>
            {linesOf(r).map((line) => {
              const l = {
                ...line,
                piecesPerCake: line.productId in sizes ? sizes[line.productId] : line.piecesPerCake,
              };
              const key = keyOf(r.id, l.productId);
              const q = qty[key] ?? { wholeCakes: 0, loosePieces: 0 };
              const set = (patch: Partial<Qty>) => setQty((all) => ({ ...all, [key]: { ...q, ...patch } }));
              const parts = allocation.get(key) ?? [];
              const sauce = isSauce(l.productId);
              // لتر للصوص، أو وحدة الصنف (كيلو)
              const unit = sauce ? (l.unit ?? SAUCE_UNIT) : l.unit;
              return (
                <div key={l.productId} className="flex flex-col gap-2 border-t border-line-soft pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <ProductName name={l.productName} className="font-semibold" />
                    <span className="text-[13px] text-muted">
                      {l.lineId === null
                        ? "ما انطلب"
                        : `طلبوا ${unit ? `${l.qtyPieces} ${unit}` : formatQuantity(l.qtyPieces, l.piecesPerCake, null, l.wholeUnit)}`}
                    </span>
                  </div>
                  <div
                    className={`grid gap-2.5 ${l.piecesPerCake === null || cakesOnly ? "grid-cols-1" : "grid-cols-2"}`}
                  >
                    {l.piecesPerCake !== null && (
                      <Stepper
                        label={wholeLabel(l.wholeUnit)}
                        value={q.wholeCakes}
                        onChange={(v) => set({ wholeCakes: v })}
                        incrementLabel={`زيد ${l.wholeUnit ?? "كيكة"} ${l.productName} لـ${r.fromName}`}
                        decrementLabel={`نقّص ${l.wholeUnit ?? "كيكة"} ${l.productName} لـ${r.fromName}`}
                      />
                    )}
                    {(l.piecesPerCake === null || !cakesOnly) && (
                      <Stepper
                        label={unit ?? "قطع"}
                        typed={sauce}
                        value={q.loosePieces}
                        onChange={(v) => set({ loosePieces: v })}
                        incrementLabel={`زيد قطعة ${l.productName} لـ${r.fromName}`}
                        decrementLabel={`نقّص قطعة ${l.productName} لـ${r.fromName}`}
                      />
                    )}
                  </div>
                  {parts.length > 0 && (
                    <span
                      className="text-[13px] text-muted"
                      aria-label={`دفعات ${l.productName} لـ${r.fromName}`}
                    >
                      {parts
                        .map(
                          (a) =>
                            `${batchLabel(a.productionDate, shelfOf(l.productId), a.frozen).text}: ${formatQuantity(a.qty, l.piecesPerCake, null, l.wholeUnit)}`,
                        )
                        .join(" · ")}
                    </span>
                  )}
                </div>
              );
            })}
            {catalog.length > 0 && (
              <button
                type="button"
                onClick={() => setAddingFor(r.id)}
                className="h-12 w-full rounded-xl border border-dashed border-line-dashed text-[15px] text-muted"
              >
                + أضف صنف ما انطلب لـ{r.fromName}
              </button>
            )}
          </li>
        ))}
      </ul>

      <FixedFooter>
        <ShortStockNotice
          items={[...short.entries()].map(([productId, missing]) => {
            const line = requests.flatMap(linesOf).find((l) => l.productId === productId)!;
            return `${line.productName} ناقص ${formatQuantityCompact(missing, line.piecesPerCake, null, line.wholeUnit)}`;
          })}
          tone={allowShort ? "warn" : "danger"}
          title={(what) =>
            allowShort ? `الناقص بيطلع على دفعة اليوم (${what})` : `ستوك المصنع ما بيكفي (${what})`
          }
        />
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-danger-soft px-3 py-2 text-center text-sm text-danger-text"
          >
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={isSaving || (short.size > 0 && !allowShort)}
          onClick={() => setReviewing(true)}
          className="h-14 rounded-[14px] bg-ink text-lg font-semibold text-white disabled:opacity-40"
        >
          {isSaving ? "لحظة…" : `طلّع ${requests.length === 1 ? "الطلب" : `الـ${requests.length} طلبات`}`}
        </button>
      </FixedFooter>

      <Dialog open={reviewing} onClose={() => setReviewing(false)} title="متأكد بدك تطلّع؟">
        <p className="text-[15px]">رح يطلع من ستوك المصنع لكل فرع:</p>
        <ul className="mt-2 flex flex-col gap-1 text-[15px]">
          {requests.map((r) => {
            const lines = linesOf(r).filter((l) => piecesOf(keyOf(r.id, l.productId), l.piecesPerCake) > 0);
            return (
              <li key={r.id} className="flex justify-between gap-3">
                <span className="font-semibold">فرع {r.fromName}</span>
                <span>
                  {lines.length} {lines.length >= 3 && lines.length <= 10 ? "أصناف" : "صنف"}
                  {drivers[r.id]?.trim() ? ` · ${drivers[r.id].trim()}` : ""}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 grid grid-cols-1 gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={confirm}
            className="h-12 rounded-xl bg-ink font-semibold text-white"
          >
            أكيد، طلّع
          </button>
          <button
            type="button"
            onClick={() => setReviewing(false)}
            className="h-12 rounded-xl border border-line-strong font-semibold"
          >
            ارجع
          </button>
        </div>
      </Dialog>

      <Dialog open={addingFor !== null} onClose={() => setAddingFor(null)} title="أضف صنف ما انطلب">
        <ul className="flex max-h-[60vh] flex-col gap-1.5 overflow-y-auto">
          {catalog
            .filter((p) => {
              const r = requests.find((x) => x.id === addingFor);
              return r ? !linesOf(r).some((l) => l.productId === p.id) : false;
            })
            .map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    const id = addingFor!;
                    setExtras((e) => ({ ...e, [id]: [...(e[id] ?? []), p.id] }));
                    setAddingFor(null);
                  }}
                  className="flex h-12 w-full items-center rounded-xl px-3 hover:bg-quiet"
                >
                  <ProductName name={p.nameEn} />
                </button>
              </li>
            ))}
        </ul>
      </Dialog>
    </>
  );
}
