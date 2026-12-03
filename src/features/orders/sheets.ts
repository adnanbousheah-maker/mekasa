import { branchRank } from "@/lib/branch-order";

type SheetDispatch = { id: string; toLocationId: string; toName: string; dispatchedAt: string };

/** أوراق الإخراج بترتيب الفروع (الصويفية، دابوق، الجبيهة) ثم الوقت، ورقم الدفعة إذا الفرع إله أكثر من وحدة. */
export function orderSheets<T extends SheetDispatch>(dispatches: T[]): { dispatch: T; trip?: number }[] {
  const sorted = [...dispatches].sort(
    (a, b) =>
      branchRank(a.toName) - branchRank(b.toName) ||
      a.toName.localeCompare(b.toName) ||
      a.dispatchedAt.localeCompare(b.dispatchedAt),
  );
  return sorted.map((d) => {
    const same = sorted.filter((x) => x.toLocationId === d.toLocationId);
    return { dispatch: d, trip: same.length > 1 ? same.indexOf(d) + 1 : undefined };
  });
}
