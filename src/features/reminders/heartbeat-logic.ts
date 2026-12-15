/** التذكيرات بتشتغل كل دقيقة؛ أكثر من هيك بدون نبضة = واقفة. */
export const HEARTBEAT_STALE_MINUTES = 10;

/** قديش النبضة متأخرة (دقايق)، أو null إذا ما في نبضة لسا أو مش متأخرة. */
export function staleMinutes(lastOkAt: string | null | undefined, now: Date): number | null {
  if (!lastOkAt) return null;
  const minutes = Math.floor((now.getTime() - new Date(lastOkAt).getTime()) / 60_000);
  return minutes >= HEARTBEAT_STALE_MINUTES ? minutes : null;
}

/** "ساعتين و5 دقايق"، "45 دقيقة". */
export function durationPhrase(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = h === 0 ? "" : h === 1 ? "ساعة" : h === 2 ? "ساعتين" : `${h} ساعات`;
  const mins = m === 0 ? "" : m === 1 ? "دقيقة" : m === 2 ? "دقيقتين" : m <= 10 ? `${m} دقايق` : `${m} دقيقة`;
  return [hours, mins].filter(Boolean).join(" و") || "أقل من دقيقة";
}
