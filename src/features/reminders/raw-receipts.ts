import { amount } from "@/features/raw/logic";

// استلام المواد الخام بالفروع (20 ديسمبر): نص تنبيه الفرق بين اللي طلع واللي وصل.

export interface RawReceiptLine {
  name: string;
  baseUnit: string;
  sent: number;
  received: number | null;
}

/** الأسطر اللي وصلها مش متل اللي طلع (السطر اللي ما انستلم لسا مش فرق). */
export function rawReceiptDiffs(lines: RawReceiptLine[]): RawReceiptLine[] {
  return lines.filter((l) => l.received !== null && Math.abs(l.received - l.sent) > 1e-9);
}

/** "حليب سائل: طلع 48 لتر ووصل 36 لتر، …" */
export function rawDiffBody(branch: string, diffs: RawReceiptLine[]): string {
  const parts = diffs.map(
    (l) => `${l.name}: طلع ${amount(l.sent, l.baseUnit)} ووصل ${amount(l.received ?? 0, l.baseUnit)}`,
  );
  return `فرع ${branch} استلم مواد خام بفرق. ${parts.join("، ")}.`;
}
