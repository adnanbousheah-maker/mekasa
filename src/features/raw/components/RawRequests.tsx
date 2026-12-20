"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  cancelRawRequestAction,
  createRawRequestAction,
  dispatchRawRequestAction,
  receiveRawRequestAction,
} from "../actions";
import { amount, packAmount } from "../logic";
import type { OrderableMaterial, RawRequestDoc } from "../queries";
import { guardNetwork } from "@/lib/network";
import { useSubmitKey } from "@/lib/submit-key";

const toNumber = (v: string) => Number(v.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)) || 0);
const field =
  "h-12 w-24 rounded-xl border border-line-strong bg-surface text-center text-lg font-bold tabular-nums";

/** الفرع بيطلب مواد خام من المصنع: بالوحدة الأساسية (مثلاً كيلو)، أو بالتعبئة إذا الأدمن حددها
 * (الحليب السائل بالكرتونة)، والكمية بتنبعت بالوحدة الأساسية (عدد التعبئات × حجمها). */
export function BranchRawOrderForm({ materials }: { materials: OrderableMaterial[] }) {
  const [qty, setQty] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isSaving, startTransition] = useTransition();
  const submitKey = useSubmitKey();
  const lines = materials
    .map((m) => ({ materialId: m.id, qty: toNumber(qty[m.id] ?? "") * (m.orderUnit?.factor ?? 1) }))
    .filter((l) => Number.isFinite(l.qty) && l.qty > 0);

  const notWhole = materials.filter((m) => m.orderUnit && !Number.isInteger(toNumber(qty[m.id] ?? "")));

  const send = () =>
    startTransition(() =>
      guardNetwork(
        async () => {
          if (notWhole.length > 0) {
            setMessage({
              ok: false,
              text: `اكتب عدد ${notWhole[0].orderUnit!.name} كامل لـ${notWhole[0].name}`,
            });
            return;
          }
          const result = await createRawRequestAction({ lines, note }, submitKey.key);
          if (result.status === "error") setMessage({ ok: false, text: result.message });
          // الصفحة بتنرسم من جديد (والفورم معها)، فالرسالة من الرابط مش من الفورم
          else router.replace("/order/raw?sent=1");
        },
        (text) => setMessage({ ok: false, text }),
      ),
    );

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2.5">
        {materials.map((m) => (
          <li
            key={m.id}
            aria-label={m.name}
            className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3"
          >
            <span className="flex flex-col">
              <span className="text-[17px] font-semibold">{m.name}</span>
              {m.orderUnit && (
                <span className="text-[13px] text-muted">
                  ال{m.orderUnit.name} = {amount(m.orderUnit.factor, m.baseUnit)}
                </span>
              )}
            </span>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                inputMode={m.orderUnit ? "numeric" : "decimal"}
                aria-label={`كمية ${m.name}`}
                value={qty[m.id] ?? ""}
                placeholder="0"
                onChange={(e) => setQty((q) => ({ ...q, [m.id]: e.target.value }))}
                className={field}
              />
              {m.orderUnit?.name ?? m.baseUnit}
            </label>
          </li>
        ))}
      </ul>
      <input
        value={note}
        maxLength={200}
        onChange={(e) => setNote(e.target.value)}
        placeholder="ملاحظة (اختياري)"
        aria-label="ملاحظة"
        className="h-12 rounded-xl border border-line-strong bg-surface px-3"
      />
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`rounded-xl px-3 py-2 text-center text-sm font-semibold ${message.ok ? "bg-ok-soft text-ok-text" : "bg-danger-soft text-danger-text"}`}
        >
          {message.text}
        </p>
      )}
      <button
        type="button"
        disabled={isSaving || lines.length === 0}
        onClick={send}
        className="h-14 rounded-[14px] bg-ink text-lg font-semibold text-white disabled:opacity-40"
      >
        {isSaving ? "لحظة…" : "ابعت الطلب للمصنع"}
      </button>
    </div>
  );
}

/** الفرع بيلغي طلبه قبل ما يطلع. */
export function CancelRawRequest({ id }: { id: string }) {
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={isSaving}
        onClick={() =>
          startTransition(() =>
            guardNetwork(async () => {
              const result = await cancelRawRequestAction(id);
              if (result.status === "error") setError(result.message);
            }, setError),
          )
        }
        className="h-12 rounded-xl border border-line-strong text-[15px] disabled:opacity-40"
      >
        {isSaving ? "لحظة…" : "الغِ الطلب"}
      </button>
      {error && <p className="text-sm text-danger-text">{error}</p>}
    </>
  );
}

/** المصنع: الكمية اللي طلعت لكل مادة (معبّاية باللي انطلب)، وبعدين "طلّعت". */
export function FactoryRawDispatch({ request }: { request: RawRequestDoc }) {
  const [sent, setSent] = useState<Record<string, string>>(() =>
    Object.fromEntries(request.lines.map((l) => [l.id, String(l.qty / (l.orderUnit?.factor ?? 1))])),
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();

  const dispatch = () =>
    startTransition(() =>
      guardNetwork(async () => {
        const result = await dispatchRawRequestAction({
          requestId: request.id,
          lines: request.lines.map((l) => ({
            lineId: l.id,
            sent: toNumber(sent[l.id] ?? "0") * (l.orderUnit?.factor ?? 1),
          })),
        });
        if (result.status === "error") setError(result.message);
      }, setError),
    );

  return (
    <div className="flex flex-col gap-2">
      {request.lines.map((l) => (
        <div key={l.id} className="flex items-center justify-between gap-3 border-t border-line-soft pt-2">
          <span className="flex flex-col">
            <span className="font-semibold">{l.materialName}</span>
            <span className="text-[13px] text-muted">طلبوا {packAmount(l.qty, l.baseUnit, l.orderUnit)}</span>
          </span>
          <label className="flex items-center gap-2 text-sm text-muted">
            <input
              inputMode="decimal"
              aria-label={`طلع ${l.materialName}`}
              value={sent[l.id] ?? ""}
              onChange={(e) => setSent((s) => ({ ...s, [l.id]: e.target.value }))}
              className={field}
            />
            {l.orderUnit?.name ?? l.baseUnit}
          </label>
        </div>
      ))}
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={isSaving}
        onClick={dispatch}
        className="h-12 rounded-xl bg-ink font-semibold text-white disabled:opacity-40"
      >
        {isSaving ? "لحظة…" : "طلّعت الطلب (بينخصم من ستوك المواد)"}
      </button>
    </div>
  );
}

/** الفرع: شو وصل من المصنع لكل مادة (معبّاية باللي طلع)، وبعدين "استلمت" (20 ديسمبر). */
export function ReceiveRawRequest({ request }: { request: RawRequestDoc }) {
  const perPack = (l: RawRequestDoc["lines"][number]) => l.orderUnit?.factor ?? 1;
  const [got, setGot] = useState<Record<string, string>>(() =>
    Object.fromEntries(request.lines.map((l) => [l.id, String((l.sent ?? 0) / perPack(l))])),
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startTransition] = useTransition();
  const submitKey = useSubmitKey();
  const lines = request.lines.map((l) => ({
    lineId: l.id,
    received: toNumber(got[l.id] ?? "0") * perPack(l),
  }));
  const short = request.lines.filter((l, i) => lines[i].received !== (l.sent ?? 0));

  const receive = () =>
    startTransition(() =>
      guardNetwork(async () => {
        if (lines.some((l) => !Number.isFinite(l.received) || l.received < 0)) {
          setError("في كمية مش منطقية");
          return;
        }
        const result = await receiveRawRequestAction({ requestId: request.id, lines }, submitKey.key);
        if (result.status === "error") setError(result.message);
      }, setError),
    );

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">شو وصلك؟ عدّل الرقم إذا في نقص.</p>
      {request.lines.map((l, i) => (
        <div key={l.id} className="flex items-center justify-between gap-3 border-t border-line-soft pt-2">
          <span className="flex flex-col">
            <span className="font-semibold">{l.materialName}</span>
            <span className="text-[13px] text-muted">
              طلع {packAmount(l.sent ?? 0, l.baseUnit, l.orderUnit)}
            </span>
          </span>
          <label className="flex items-center gap-2 text-sm text-muted">
            <input
              inputMode={l.orderUnit ? "numeric" : "decimal"}
              aria-label={`وصل ${l.materialName}`}
              value={got[l.id] ?? ""}
              onChange={(e) => setGot((g) => ({ ...g, [l.id]: e.target.value }))}
              className={`${field} ${lines[i].received !== (l.sent ?? 0) ? "border-danger text-danger-text" : ""}`}
            />
            {l.orderUnit?.name ?? l.baseUnit}
          </label>
        </div>
      ))}
      {short.length > 0 && (
        <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger-text">
          اللي وصل مش متل اللي طلع ({short.map((l) => l.materialName).join("، ")}). الإدارة رح تشوف الفرق.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger-text">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={isSaving}
        onClick={receive}
        className="h-12 rounded-xl bg-ink font-semibold text-white disabled:opacity-40"
      >
        {isSaving ? "لحظة…" : "استلمت"}
      </button>
    </div>
  );
}
