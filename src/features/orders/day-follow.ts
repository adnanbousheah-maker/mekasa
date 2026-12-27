import { branchRank } from "@/lib/branch-order";
import type { DayProduct } from "./day-summary";
import { moldTotal, type MoldTotal } from "./molds";
import type { DispatchDoc } from "./queries";

// متابعة يوم (27 ديسمبر): شو انعمل بالمصنع، شو طلع لكل فرع، وشو استلم الفرع فعلاً.

export interface FollowCell {
  sent: number;
  // null: لسا ما استلموا ولا إخراج من اللي فيه هالصنف
  received: number | null;
  // في إخراج لسا بالطريق
  onRoad: boolean;
  // في فرق لسا ما انأخذ فيه قرار
  open: boolean;
}

export interface FollowBranch {
  id: string;
  name: string;
  sent: MoldTotal;
  received: MoldTotal;
  onRoad: number;
  openDifferences: number;
  // آخر استلام
  receivedAt: string | null;
}

export interface FollowRow {
  product: DayProduct;
  produced: number;
  sent: number;
  received: number;
  byBranch: Map<string, FollowCell>;
}

export interface DayFollow {
  branches: FollowBranch[];
  rows: FollowRow[];
  produced: MoldTotal;
  sent: MoldTotal;
  received: MoldTotal;
}

export function followDay(
  products: DayProduct[],
  production: { productId: string; qtyPieces: number }[],
  dispatches: DispatchDoc[],
): DayFollow {
  const byId = new Map(products.map((p) => [p.id, p]));
  const produced = new Map<string, number>();
  for (const l of production) produced.set(l.productId, (produced.get(l.productId) ?? 0) + l.qtyPieces);

  const branches = new Map<string, FollowBranch>();
  const cells = new Map<string, Map<string, FollowCell>>();
  for (const d of dispatches) {
    const branch = branches.get(d.toLocationId) ?? {
      id: d.toLocationId,
      name: d.toName,
      sent: { cakes: 0, pieces: 0 },
      received: { cakes: 0, pieces: 0 },
      onRoad: 0,
      openDifferences: 0,
      receivedAt: null,
    };
    if (d.status === "in_transit") branch.onRoad += 1;
    if (d.receivedAt && (!branch.receivedAt || d.receivedAt > branch.receivedAt))
      branch.receivedAt = d.receivedAt;
    branches.set(d.toLocationId, branch);

    for (const l of d.lines) {
      if (!byId.has(l.productId)) continue;
      const row = cells.get(l.productId) ?? new Map<string, FollowCell>();
      const cell = row.get(d.toLocationId) ?? { sent: 0, received: null, onRoad: false, open: false };
      const open = !!l.received && l.received.qtyPieces !== l.qtyPieces && !l.received.resolution;
      if (open) branch.openDifferences += 1;
      row.set(d.toLocationId, {
        sent: cell.sent + l.qtyPieces,
        received: l.received ? (cell.received ?? 0) + l.received.qtyPieces : cell.received,
        onRoad: cell.onRoad || !l.received,
        open: cell.open || open,
      });
      cells.set(l.productId, row);
    }
  }

  const rows = products.flatMap((product): FollowRow[] => {
    const byBranch = cells.get(product.id) ?? new Map<string, FollowCell>();
    const made = produced.get(product.id) ?? 0;
    const list = [...byBranch.values()];
    if (made === 0 && list.length === 0) return [];
    return [
      {
        product,
        produced: made,
        sent: list.reduce((s, c) => s + c.sent, 0),
        received: list.reduce((s, c) => s + (c.received ?? 0), 0),
        byBranch,
      },
    ];
  });
  const molds = (pick: (r: FollowRow) => number) =>
    moldTotal(rows.map((r) => ({ qtyPieces: pick(r), product: r.product })));
  return {
    branches: [...branches.values()]
      .map((b) => ({
        ...b,
        sent: molds((r) => r.byBranch.get(b.id)?.sent ?? 0),
        received: molds((r) => r.byBranch.get(b.id)?.received ?? 0),
      }))
      .sort((a, b) => branchRank(a.name) - branchRank(b.name) || a.name.localeCompare(b.name, "ar")),
    rows,
    produced: molds((r) => r.produced),
    sent: molds((r) => r.sent),
    received: molds((r) => r.received),
  };
}

/**
 * إنتاج انسجّل بعد ما بلّش الجرد (27 ديسمبر): الكيك بيكون انعدّ بالجرد وبعدين انضاف مرة ثانية.
 * بيرجّع وقت أول تسجيل متأخر، أو null.
 */
export function productionAfterCount(countStartedAt: string | null, recordedAt: string[]): string | null {
  if (!countStartedAt) return null;
  const start = new Date(countStartedAt).getTime();
  return recordedAt.filter((at) => new Date(at).getTime() > start).sort()[0] ?? null;
}
