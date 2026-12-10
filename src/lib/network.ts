/**
 * النت فصل وطلب السيرفر ما رجّع رد: Safari بيكتب "Load failed"، Chrome "Failed to fetch".
 * بدون هالفحص الخطأ كان يوصل لشاشة "صار خطأ بهالشاشة" والموظف يخسر اللي كتبه.
 */
export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /load failed|failed to fetch|networkerror|network request failed|network connection was lost|fetch failed|chunkloaderror|loading chunk/i.test(
    message,
  );
}

/** الطلب ممكن يكون وصل السيرفر وانحفظ قبل ما النت يفصل، فلازم يشوف قبل ما يعيد. */
export const NETWORK_ERROR_MESSAGE =
  "النت فصل وما وصلنا رد. تأكد إنه النت رجع، وقبل ما تعيد شوف إذا انحفظ (حدّث الصفحة).";

/** بيشغّل عملية فيها طلب للسيرفر: خطأ النت بيصير رسالة بالشاشة بدل شاشة الخطأ، وأي خطأ ثاني بيضل متل ما هو. */
export async function guardNetwork(
  task: () => Promise<unknown>,
  onNetworkError: (message: string) => void,
): Promise<void> {
  try {
    await task();
  } catch (error) {
    if (!isNetworkError(error)) throw error;
    onNetworkError(NETWORK_ERROR_MESSAGE);
  }
}
