import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { ProductName } from "@/components/ui/ProductName";
import {
  ExportButton,
  Kpi,
  PageHeader,
  tableClass,
  tdClass,
  thClass,
  theadRowClass,
} from "@/features/admin/components/AdminBits";
import { canEdit, requireManager } from "@/features/auth/session";
import { listAdminLocations } from "@/features/locations/queries";
import { DifferenceList } from "@/features/orders/components/DifferenceList";
import type { FollowCell } from "@/features/orders/day-follow";
import { shiftDate, type DayProduct } from "@/features/orders/day-summary";
import { docAmount } from "@/features/orders/differences";
import { moldPhrase } from "@/features/orders/molds";
import { dayFollowUp } from "@/features/orders/queries";
import { businessDate, formatClock, formatLongDate } from "@/lib/time";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// متابعة اليوم (27 ديسمبر، طلب صاحب المشروع): الإنتاج، اللي طلع، واللي استلموه، بصفحة وحدة لكل يوم.
export default function TodayPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Today searchParams={searchParams} />
    </Suspense>
  );
}

const amount = (pieces: number, p: DayProduct) =>
  docAmount(pieces, {
    kind: p.kind === "sauce" ? "sauce" : "cake",
    unit: p.unit ?? null,
    piecesPerCake: p.piecesPerCake,
    wholeUnit: p.wholeUnit ?? null,
  });

async function Today({ searchParams }: { searchParams: SearchParams }) {
  const { date: param } = await searchParams;
  const editor = canEdit(await requireManager());
  await connection();
  const today = businessDate(new Date());
  const date = typeof param === "string" && ISO.test(param) && param <= today ? param : today;
  const [{ follow, differences, production, count, lateProduction }, locations] = await Promise.all([
    dayFollowUp(date),
    listAdminLocations(),
  ]);
  const { branches, rows } = follow;
  const open = differences.filter((d) => d.decision === null).length;
  const href = (d: string) => (d === today ? "/admin/today" : `/admin/today?date=${d}`);
  const arrow = "flex h-12 items-center rounded-xl border border-line-strong bg-surface px-3 text-sm";

  return (
    <>
      <PageHeader
        title="متابعة اليوم"
        subtitle="شو انعمل بالمصنع، شو طلع للفروع، وشو استلموا فعلاً"
        actions={<ExportButton href={`/admin/export/day-follow?date=${date}`} />}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">
          {formatLongDate(date)}
          {date === today ? " (اليوم)" : ""}
        </h2>
        <div className="flex gap-2">
          <Link href={href(shiftDate(date, -1))} className={arrow}>
            → اليوم اللي قبل
          </Link>
          {date !== today && (
            <Link href={href(shiftDate(date, 1))} className={arrow}>
              اللي بعده ←
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Kpi
          label="الإنتاج"
          value={moldPhrase(follow.produced)}
          note={
            production.length === 0
              ? "ما انسجّل إنتاج لسا"
              : production.map((p) => `${p.by} ${formatClock(new Date(p.at))}`).join("، ")
          }
          tone={production.length === 0 ? "warn" : undefined}
        />
        <Kpi
          label="طلع من المصنع"
          value={moldPhrase(follow.sent)}
          note="كيكات كاملة، بدون الكبّات والصوصات"
        />
        <Kpi label="استلمت الفروع" value={moldPhrase(follow.received)} />
        <Kpi
          label="فروقات بدها قرار"
          value={open}
          note={open === 0 ? "كل شي تمام" : "تحت، كل فرق إله زر"}
          tone={open > 0 ? "danger" : undefined}
        />
      </div>

      {lateProduction && count && (
        <p role="note" className="rounded-xl bg-warn-soft px-3 py-2.5 text-sm text-warn-text">
          <span className="font-semibold">انتبه: </span>
          جرد المصنع بلّش {formatClock(new Date(count.at))} ({count.by})، وفي إنتاج انسجّل بعده الساعة{" "}
          {formatClock(new Date(lateProduction))}. إذا هالكيك كان معدود بالجرد، فهو محسوب مرتين بالستوك.{" "}
          <Link href={`/admin/counts/${count.id}`} className="font-semibold underline">
            شوف الجرد
          </Link>
        </p>
      )}

      {differences.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
          <h2 className="text-[17px] font-bold">فروقات الاستلام</h2>
          <DifferenceList
            items={differences}
            branches={locations.filter((l) => l.kind === "branch")}
            editor={editor}
            showRoute
          />
        </div>
      )}

      {branches.length > 0 && (
        <ul aria-label="الفروع" className="grid gap-3 md:grid-cols-3">
          {branches.map((b) => (
            <li key={b.id} className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4">
              <span className="flex items-center justify-between gap-2">
                <span className="font-bold">{b.name}</span>
                <span
                  className={`rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${
                    b.onRoad > 0
                      ? "bg-info-soft text-info-text"
                      : b.openDifferences > 0
                        ? "bg-danger-soft text-danger-text"
                        : "bg-ok-soft text-ok-text"
                  }`}
                >
                  {b.onRoad > 0
                    ? "في إخراج بالطريق"
                    : b.openDifferences > 0
                      ? `فروقات: ${b.openDifferences}`
                      : "مستلم تمام"}
                </span>
              </span>
              <span className="text-sm">
                طلع {moldPhrase(b.sent)} · وصل {moldPhrase(b.received)}
              </span>
              <span className="text-[13px] text-muted">
                {b.receivedAt ? `آخر استلام ${formatClock(new Date(b.receivedAt))}` : "ما استلموا لسا"}
              </span>
            </li>
          ))}
        </ul>
      )}

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-dashed p-6 text-center text-muted">
          ما انسجّل إنتاج ولا طلع شي بهاليوم.
        </p>
      ) : (
        <>
          <ul aria-label="صنف صنف" className="flex flex-col gap-2 md:hidden">
            {rows.map((r) => (
              <li key={r.product.id} className="rounded-2xl border border-line bg-surface px-4 py-3">
                <span className="font-semibold">
                  <ProductName name={r.product.nameEn} />
                </span>
                <span className="block text-[13px] text-muted">
                  الإنتاج: {r.produced ? amount(r.produced, r.product) : "—"} · طلع:{" "}
                  {r.sent ? amount(r.sent, r.product) : "—"}
                </span>
                {r.byBranch.size > 0 && (
                  <span className="mt-1.5 flex flex-col gap-1 text-sm">
                    {branches.flatMap((b) => {
                      const c = r.byBranch.get(b.id);
                      return c
                        ? [
                            <span key={b.id} className="flex justify-between gap-2">
                              <span>{b.name}</span>
                              <Cell cell={c} product={r.product} />
                            </span>,
                          ]
                        : [];
                    })}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
            <table className={tableClass}>
              <thead>
                <tr className={theadRowClass}>
                  <th scope="col" className={thClass}>
                    الصنف
                  </th>
                  <th scope="col" className={thClass}>
                    الإنتاج
                  </th>
                  <th scope="col" className={thClass}>
                    طلع
                  </th>
                  {branches.map((b) => (
                    <th key={b.id} scope="col" className={thClass}>
                      {b.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.product.id} className="border-t border-line-soft">
                    <th scope="row" className={`${tdClass} text-right font-semibold`}>
                      <ProductName name={r.product.nameEn} />
                    </th>
                    <td className={tdClass}>{r.produced ? amount(r.produced, r.product) : "—"}</td>
                    <td className={tdClass}>{r.sent ? amount(r.sent, r.product) : "—"}</td>
                    {branches.map((b) => {
                      const c = r.byBranch.get(b.id);
                      return (
                        <td key={b.id} className={tdClass}>
                          {c ? <Cell cell={c} product={r.product} /> : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

/** "6 كيكات ✓"، أو "طلع 6 · وصل 5" بالأحمر، أو "بالطريق". */
function Cell({ cell, product }: { cell: FollowCell; product: DayProduct }) {
  const sent = amount(cell.sent, product);
  if (cell.onRoad)
    return (
      <span>
        {sent} <span className="text-info-text">بالطريق</span>
      </span>
    );
  if (cell.received === cell.sent && !cell.open)
    return (
      <span>
        {sent} <span className="text-ok-text">✓</span>
      </span>
    );
  return (
    <span className={cell.open ? "font-semibold text-danger-text" : "text-muted"}>
      طلع {sent} · وصل {cell.received ? amount(cell.received, product) : "ولا شي"}
    </span>
  );
}
