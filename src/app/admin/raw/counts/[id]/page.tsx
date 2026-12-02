import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { PageHeader } from "@/features/admin/components/AdminBits";
import { canEdit, requireManager } from "@/features/auth/session";
import { CorrectRawLine } from "@/features/raw/components/CorrectRawLine";
import { amount } from "@/features/raw/logic";
import { getRawCount } from "@/features/raw/queries";
import { businessDate, formatClock, formatLongDate } from "@/lib/time";

type Params = Promise<{ id: string }>;
const UUID = /^[0-9a-f-]{36}$/i;

// جرد مواد أولية مؤكد، والأدمن بيصحّح أي سطر بسبب (2 ديسمبر)
export default function RawCountPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <RawCount params={params} />
    </Suspense>
  );
}

const when = (at: string) => `${formatLongDate(businessDate(new Date(at)))} · ${formatClock(new Date(at))}`;

async function RawCount({ params }: { params: Params }) {
  const { id } = await params;
  const editor = canEdit(await requireManager());
  await connection();
  const count = UUID.test(id) ? await getRawCount(id) : null;
  if (!count) {
    return (
      <>
        <PageHeader title="الجرد مش موجود" />
        <Link href="/admin/raw" className="text-sm font-semibold text-info-text">
          رجوع للمواد الأولية
        </Link>
      </>
    );
  }
  return (
    <>
      <PageHeader
        title={`جرد مواد ${count.locationName}`}
        subtitle={`${when(count.startedAt)} · ${count.countedBy}`}
        actions={
          <Link
            href="/admin/raw"
            className="flex h-11 items-center rounded-xl border border-line-strong bg-surface px-4"
          >
            المواد الأولية
          </Link>
        }
      />
      <div className="scroll-hint overflow-x-auto rounded-2xl border border-line bg-surface">
        <table aria-label="أسطر الجرد" className="w-full min-w-[420px] border-collapse text-sm">
          <thead>
            <tr className="bg-table-head text-table-head-text">
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                المادة
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                انكتب
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                بالوحدة الأساسية
              </th>
              {editor && <th scope="col" className="px-3 py-2.5" />}
            </tr>
          </thead>
          <tbody>
            {count.lines.map((l) => (
              <tr key={l.id} aria-label={l.materialName} className="border-t border-line-soft">
                <th scope="row" className="px-3 py-2 text-right font-semibold">
                  {l.materialName}
                </th>
                <td className="px-3 py-2 text-center tabular-nums">
                  {l.multiUnit
                    ? "أكثر من تعبئة"
                    : l.unitName
                      ? `${l.enteredQty} ${l.unitName}`
                      : amount(l.enteredQty, l.baseUnit)}
                </td>
                <td className="px-3 py-2 text-center tabular-nums">{amount(l.qtyBase, l.baseUnit)}</td>
                {editor && (
                  <td className="px-3 py-2 text-center">
                    <CorrectRawLine line={l} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section
        aria-label="التصحيحات"
        className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4"
      >
        <h2 className="text-lg font-bold">التصحيحات</h2>
        {count.corrections.length === 0 && <p className="text-sm text-muted">ما انصحّح شي بهالجرد.</p>}
        {count.corrections.map((c) => (
          <p key={c.id} className="border-b border-line-soft py-2 text-sm last:border-b-0">
            <strong>{c.materialName}</strong>: {amount(c.before, c.baseUnit)} ← {amount(c.after, c.baseUnit)}{" "}
            · {c.reason} ·{" "}
            <span className="text-muted">
              {c.by} · {when(c.at)}
            </span>
          </p>
        ))}
      </section>
    </>
  );
}
