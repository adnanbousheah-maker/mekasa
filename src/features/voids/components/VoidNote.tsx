import { formatDateTime } from "@/lib/time";
import { voidInfo, type VoidKind } from "../queries";

/** "انلغى · مين · إيمتى · السبب" لمستند ملغي (بيرسم ولا شي إذا مش ملغي). */
export async function VoidNote({ kind, id, label }: { kind: VoidKind; id: string; label: string }) {
  const info = await voidInfo(kind, id);
  if (!info) return null;
  return (
    <p role="note" className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm text-danger-text">
      <span className="font-semibold">{label}</span> · {info.voidedBy} ·{" "}
      {formatDateTime(new Date(info.voidedAt))}
      <br />
      السبب: {info.reason}
    </p>
  );
}
