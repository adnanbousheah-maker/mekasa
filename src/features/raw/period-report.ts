// تقرير المواد الأولية لفترة (7 ديسمبر): لكل مادة أول الفترة + المستلم − آخر الفترة = اللي راح.
// اللي راح = الاستهلاك (فروقات الجرد) + اللي طلع للفروع. الحساب بالوحدة الأساسية، والأيام أيام جرد (5 الصبح).

export type RawMoveKind = "receipt" | "issue" | "opening_balance" | "count_adjustment" | "admin_correction";

export interface RawLedgerMove {
  materialId: string;
  day: string; // يوم الجرد YYYY-MM-DD
  kind: RawMoveKind;
  qtyBase: number;
  // صرف لطلب فرع (مش صرف قديم للإنتاج)
  toBranch: boolean;
}

export interface RawPeriodRow {
  materialId: string;
  // الموجود أول الفترة (مع الرصيد الافتتاحي إذا أول جرد للمادة صار جوا الفترة)
  opening: number;
  received: number;
  // طلع لطلبات الفروع
  toBranches: number;
  // الاستهلاك = نقص الجرد (والصرف القديم للإنتاج)، الزيادة بالجرد بتنقصه
  consumed: number;
  closing: number;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function summarizeRawPeriod(
  moves: RawLedgerMove[],
  from: string,
  to: string,
): Map<string, RawPeriodRow> {
  const rows = new Map<string, RawPeriodRow>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { materialId: id, opening: 0, received: 0, toBranches: 0, consumed: 0, closing: 0 };
      rows.set(id, r);
    }
    return r;
  };
  for (const m of moves) {
    if (m.day > to) continue;
    const r = row(m.materialId);
    if (m.day < from) {
      r.opening += m.qtyBase;
      continue;
    }
    // رصيد افتتاحي أو تصحيح وحدة (opening_balance) جوا الفترة مش استهلاك
    if (m.kind === "opening_balance") r.opening += m.qtyBase;
    else if (m.kind === "receipt") r.received += m.qtyBase;
    else if (m.kind === "issue" && m.toBranch) r.toBranches -= m.qtyBase;
    else r.consumed -= m.qtyBase;
  }
  for (const r of rows.values()) {
    r.opening = r3(r.opening);
    r.received = r3(r.received);
    r.toBranches = r3(r.toBranches);
    r.consumed = r3(r.consumed);
    r.closing = r3(r.opening + r.received - r.toBranches - r.consumed);
  }
  return rows;
}
