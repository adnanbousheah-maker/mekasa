"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { ProductName } from "@/components/ui/ProductName";
import { QuantityField } from "@/components/ui/QuantityField";
import { Stepper } from "@/components/ui/Stepper";
import { countPhrase, formatQuantity, SAUCE_UNIT, unitOf, wholeLabel } from "@/lib/units";
import { createRequestAction, editRequestAction } from "../actions";
import { LETTERS, MAX_REQUEST_PIECES } from "../logic";
import { forgottenItems, linesSummary, orderTarget, suggestQuantity } from "../logic";
import type { OrderProduct } from "../queries";
import { matches } from "@/features/reports/filters";
import { FixedFooter } from "@/components/ui/FixedFooter";
import { guardNetwork } from "@/lib/network";
import { useSubmitKey } from "@/lib/submit-key";

type Row = { wholeCakes: number; loosePieces: number; suggestedPieces: number };

/** design/branch/Order: الكميات مقترحة (استهلاك بكرا − الموجود)، ومراجعة قبل الإرسال. */
export function OrderForm({
  products,
  tomorrowName,
  packaging = false,
  cakesOnly = false,
  edit,
}: {
  products: OrderProduct[];
  tomorrowName: string;
  // طلب تغليف: كميات بالحبة بخانة رقم، وما بنعرض ستوك الفرع (ما بينجرد لسا)
  packaging?: boolean;
  // إعداد الأدمن: المصنع بيطلّع كيكات كاملة بس (بدون خانة قطع)
  cakesOnly?: boolean;
  // تعديل طلب (خلال ربع ساعة): الكميات من الطلب نفسه
  edit?: {
    requestId: string;
    rows: Record<string, { wholeCakes: number; loosePieces: number }>;
    letters?: string | null;
  };
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(
      products.map((p) => {
        const suggested = suggestQuantity(
          orderTarget(p.avgPieces, p.parPieces, p.minTomorrow, p.piecesPerCake),
          p.stockPieces,
          p.piecesPerCake,
        );
        if (!edit) return [p.id, suggested];
        const was = edit.rows[p.id] ?? { wholeCakes: 0, loosePieces: 0 };
        return [p.id, { ...was, suggestedPieces: suggested.suggestedPieces }];
      }),
    ),
  );
  // حروف (A–Z) مع الطلب من المصنع، بدون عدد
  const [letters, setLetters] = useState<string[]>(() => (edit?.letters ?? "").split("").filter(Boolean));
  const toggleLetter = (c: string) =>
    setLetters((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c].sort()));
  const [q, setQ] = useState("");
  const [review, setReview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  const submitKey = useSubmitKey();

  const visible = useMemo(() => products.filter((p) => matches(q.trim(), p.nameEn, p.nameAr)), [products, q]);
  const picked = products.filter((p) => rows[p.id].wholeCakes + rows[p.id].loosePieces > 0);
  const forgotten = forgottenItems(products, rows);
  // التغليف والصوصات بالحبة
  const byUnit = (p: OrderProduct) => packaging || p.kind === "sauce";
  const pickedSauces = picked.filter((p) => p.kind === "sauce");
  const sauceUnits = pickedSauces.reduce((n, p) => n + rows[p.id].loosePieces, 0);
  const summary = packaging
    ? `${picked.length} ${picked.length >= 3 && picked.length <= 10 ? "أصناف" : "صنف"} · ${picked.reduce((n, p) => n + rows[p.id].loosePieces, 0)} حبة`
    : [
        picked.length > pickedSauces.length || pickedSauces.length === 0
          ? linesSummary(picked.filter((p) => p.kind !== "sauce").map((p) => rows[p.id]))
          : "",
        sauceUnits > 0 ? `${sauceUnits} ${SAUCE_UNIT} صوص` : "",
        letters.length ? `حروف ${letters.join(" ")}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
  const firstSauce = visible.find((p) => p.kind === "sauce")?.id;
  // عنوان لكل تصنيف (إذا الأدمن حط تصنيفات): أول صنف من كل تصنيف
  const grouped = !packaging && visible.some((p) => p.kind !== "sauce" && p.category);
  const categoryStarts = new Set(
    visible
      .filter((p) => p.kind !== "sauce")
      .filter((p, i, list) => i === 0 || list[i - 1].category !== p.category)
      .map((p) => p.id),
  );
  const update = (id: string, key: "wholeCakes" | "loosePieces", value: number) =>
    setRows((r) => ({ ...r, [id]: { ...r[id], [key]: value } }));

  const send = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const input = {
          lines: picked.map((p) => ({ productId: p.id, ...rows[p.id] })),
          missing: forgotten.map((p) => ({ productId: p.id, suggestedPieces: rows[p.id].suggestedPieces })),
          letters: packaging ? "" : letters.join(""),
        };
        const result = edit
          ? await editRequestAction(edit.requestId, input)
          : await createRequestAction(input, submitKey.key);
        if (result.status === "error") {
          setError(result.message);
          setReview(false);
        } else
          router.replace(edit ? "/orders?edited=1" : packaging ? "/orders?sent=packaging" : "/orders?sent=1");
      }, setError),
    );

  return (
    <>
      <label className="flex h-12 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="text-muted"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="دوّر على صنف"
          aria-label="دوّر على صنف"
          className="grow bg-transparent text-base outline-none"
        />
      </label>

      <ul className="flex flex-col gap-2.5">
        {visible.map((p) => {
          const row = rows[p.id];
          const active = row.wholeCakes + row.loosePieces > 0;
          const item = (
            <li
              key={p.id}
              aria-label={p.nameEn}
              className={`flex flex-col gap-2.5 rounded-2xl bg-surface p-3 ${active ? "border-2 border-ink" : "border border-line"}`}
            >
              {byUnit(p) ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <ProductName name={p.nameEn} className="text-[17px] font-semibold" />
                    {!packaging && (
                      <span className="text-[13px] text-muted">
                        عندك {Math.max(0, p.stockPieces)} {unitOf(p)}
                      </span>
                    )}
                  </div>
                  <QuantityField
                    label={`عدد ${p.nameEn}`}
                    value={row.loosePieces}
                    max={packaging ? 9999 : MAX_REQUEST_PIECES}
                    onChange={(v) => update(p.id, "loosePieces", v)}
                  />
                </div>
              ) : (
                <>
                  <div className="flex flex-col">
                    <ProductName name={p.nameEn} className="text-[17px] font-semibold" />
                    <span className="text-[13px] text-muted">
                      عندك {formatQuantity(Math.max(0, p.stockPieces), p.piecesPerCake, p.unit, p.wholeUnit)}
                      {p.minTomorrow !== null
                        ? ` · حد ${tomorrowName || "بكرا"} ${formatQuantity(p.minTomorrow, p.piecesPerCake, p.unit, p.wholeUnit)}`
                        : p.avgPieces !== null
                          ? ` · بيروح ${formatQuantity(p.avgPieces, p.piecesPerCake, p.unit, p.wholeUnit)} يوم ${tomorrowName}`
                          : p.parPieces !== undefined &&
                            ` · الهدف ${formatQuantity(p.parPieces, p.piecesPerCake, p.unit, p.wholeUnit)}`}
                    </span>
                  </div>
                  <div
                    className={`grid gap-2.5 ${p.piecesPerCake === null || cakesOnly ? "grid-cols-1" : "grid-cols-2"}`}
                  >
                    {p.piecesPerCake !== null && (
                      <Stepper
                        label={wholeLabel(p.wholeUnit)}
                        value={row.wholeCakes}
                        onChange={(v) => update(p.id, "wholeCakes", v)}
                        incrementLabel={`زيد ${p.wholeUnit ?? "كيكة"} ${p.nameEn}`}
                        decrementLabel={`نقّص ${p.wholeUnit ?? "كيكة"} ${p.nameEn}`}
                      />
                    )}
                    {(p.piecesPerCake === null || !cakesOnly) && (
                      <Stepper
                        label={p.piecesPerCake === null ? (p.unit ?? "قطع (قطع بس)") : "قطع"}
                        max={MAX_REQUEST_PIECES}
                        value={row.loosePieces}
                        onChange={(v) => update(p.id, "loosePieces", v)}
                        incrementLabel={`زيد قطعة ${p.nameEn}`}
                        decrementLabel={`نقّص قطعة ${p.nameEn}`}
                      />
                    )}
                  </div>
                </>
              )}
            </li>
          );
          if (grouped && categoryStarts.has(p.id)) {
            return [
              <li key={`category-${p.id}`} className="pt-2">
                <h2 className="text-lg font-bold">{p.category ?? "بدون تصنيف"}</h2>
              </li>,
              item,
            ];
          }
          if (p.id !== firstSauce) return item;
          return [
            <li key="sauces-title" className="pt-3">
              <h2 className="text-lg font-bold">الصوصات</h2>
              <span className="text-[13px] text-muted">بتوصل مع الكيك، باللتر</span>
            </li>,
            item,
          ];
        })}
        {!packaging && (
          <li
            aria-label="حروف"
            className={`mt-3 flex flex-col gap-2.5 rounded-2xl bg-surface p-3 ${letters.length ? "border-2 border-ink" : "border border-line"}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col">
                <h2 className="text-[17px] font-semibold">حروف</h2>
                <span className="text-[13px] text-muted">
                  كبّس على الحروف اللي بدك ياها، والمصنع بيبعتها مع الطلبية
                </span>
              </div>
              {letters.length > 0 && (
                <button
                  type="button"
                  onClick={() => setLetters([])}
                  className="h-12 shrink-0 rounded-xl border border-line-strong px-3 text-sm"
                >
                  امسح الحروف
                </button>
              )}
            </div>
            <div className="grid grid-cols-6 gap-1.5" dir="ltr">
              {LETTERS.map((c) => {
                const on = letters.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={on}
                    aria-label={`حرف ${c}`}
                    onClick={() => toggleLetter(c)}
                    className={`h-12 rounded-xl font-latin text-lg font-semibold ${on ? "bg-ink text-white" : "border border-line-strong bg-surface"}`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </li>
        )}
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
        <span className="text-center text-sm text-muted">{summary}</span>
        <button
          type="button"
          onClick={() => setReview(true)}
          className="flex h-14 items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white"
        >
          مراجعة الطلب
        </button>
      </FixedFooter>

      <Dialog open={review} onClose={() => setReview(false)} title="راجع طلبك قبل الإرسال">
        {picked.length === 0 ? (
          <p className="mb-4 text-muted">ما اخترت ولا صنف لسا</p>
        ) : (
          <ul className="mb-4 flex max-h-[50vh] flex-col overflow-y-auto">
            {picked.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 border-b border-line-soft py-2.5">
                <ProductName name={p.nameEn} className="font-semibold" />
                <span className="text-muted">
                  {[
                    rows[p.id].wholeCakes ? countPhrase(rows[p.id].wholeCakes, "cake") : "",
                    rows[p.id].loosePieces
                      ? byUnit(p)
                        ? `${rows[p.id].loosePieces} ${p.kind === "sauce" ? unitOf(p) : "حبة"}`
                        : p.unit
                          ? `${rows[p.id].loosePieces} ${p.unit}`
                          : countPhrase(rows[p.id].loosePieces, "piece")
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" + ")}
                </span>
              </li>
            ))}
          </ul>
        )}
        {letters.length > 0 && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-quiet p-3">
            <span className="font-semibold">حروف</span>
            <span dir="ltr" className="font-latin text-lg font-semibold tracking-widest">
              {letters.join(" ")}
            </span>
          </div>
        )}
        {picked.length === 0 && letters.length > 0 && (
          <p className="mb-4 text-sm text-muted">الحروف بتنبعت مع طلب الكيك. اختار صنف واحد على الأقل.</p>
        )}
        {picked.length > 0 && forgotten.length > 0 && (
          <div role="alert" className="mb-4 flex flex-col gap-1.5 rounded-xl bg-warn-soft p-3 text-warn-text">
            <span className="font-semibold">
              دير بالك: {forgotten.length === 1 ? "هالصنف انت ما طلبته" : "هالأصناف انت ما طلبتها"}
            </span>
            <ul className="flex flex-col gap-0.5 text-sm">
              {forgotten.map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <ProductName name={p.nameEn} />
                  <span>
                    المقترح {formatQuantity(rows[p.id].suggestedPieces, p.piecesPerCake, p.unit, p.wholeUnit)}
                  </span>
                </li>
              ))}
            </ul>
            <span className="text-[13px]">إذا بتبعت بدونهم، المدير رح يشوفهم بالطلب.</span>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={picked.length === 0 || isSaving}
            onClick={send}
            className="h-14 rounded-[14px] bg-ink text-lg font-semibold text-white disabled:opacity-40"
          >
            {isSaving
              ? "لحظة…"
              : edit
                ? "احفظ التعديل"
                : packaging
                  ? "إرسال الطلب لمستودع التغليف"
                  : "إرسال الطلب للمصنع"}
          </button>
          <button
            type="button"
            onClick={() => setReview(false)}
            className="h-12 rounded-xl border border-line-strong"
          >
            رجوع للتعديل
          </button>
        </div>
      </Dialog>
    </>
  );
}
