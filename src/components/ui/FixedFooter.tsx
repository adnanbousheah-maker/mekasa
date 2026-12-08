"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// الشريط الثابت تحت الشاشة (التأكيد والملخص والتنبيهات). طوله بيتغيّر (تنبيه بيطلع أو بيختفي)،
// فبنحط قبله مسافة بنفس طوله بالضبط، مشان آخر شي بالصفحة (متل "+ أضف صنف") ما يضل مخفي وراه.
export function FixedFooter({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(176);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      setHeight(el.offsetHeight);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <>
      <div aria-hidden="true" style={{ height: height + 16 }} />
      <div ref={ref} className="fixed inset-x-0 bottom-0 border-t border-line bg-surface">
        <div className="mx-auto flex w-full max-w-md flex-col gap-2 px-5 pt-3 pb-6">{children}</div>
      </div>
    </>
  );
}
