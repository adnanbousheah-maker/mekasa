"use client";

import { useEffect } from "react";
import { isNetworkError } from "@/lib/network";
import { reportClientErrorAction } from "./actions";

/**
 * شاشة الخطأ بالعربي: بتبعت الخطأ لسجلات السيرفر، وزر يجرّب كمان مرة أو يحدّث الصفحة.
 * إذا الخطأ من النت (Safari: "Load failed")، بتقول هيك، وبتجرّب لحالها لما النت يرجع.
 */
export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  const offline = isNetworkError(error);

  useEffect(() => {
    const e = error instanceof Error ? (error as Error & { digest?: string }) : null;
    const send = () => {
      reportClientErrorAction({
        message: e?.message ?? String(error),
        digest: e?.digest,
        stack: e?.stack,
        path: window.location.pathname,
      }).catch(() => {});
    };
    // بدون نت التقرير نفسه ما بيوصل، فبنستنى النت يرجع
    if (navigator.onLine) send();
    else window.addEventListener("online", send, { once: true });
    return () => window.removeEventListener("online", send);
  }, [error]);

  useEffect(() => {
    if (!offline) return;
    const back = () => {
      retry();
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [offline, retry]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <span aria-hidden="true" className="text-4xl">
        {offline ? "📶" : "⚠"}
      </span>
      <h1 className="text-[22px] font-bold">{offline ? "النت فصل" : "صار خطأ بهالشاشة"}</h1>
      <p className="text-base text-muted">
        {offline
          ? "تأكد من الواي فاي أو البيانات وجرّب كمان مرة. اللي انحفظ قبل ما بيضيع."
          : "اللي حفظته قبل ما بيضيع. جرّب كمان مرة، وإذا رجع الخطأ حدّث الصفحة."}
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="flex h-14 w-full items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white"
      >
        جرّب كمان مرة
      </button>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="flex h-12 w-full items-center justify-center rounded-[14px] border border-line-strong text-base"
      >
        حدّث الصفحة
      </button>
    </main>
  );
}
