"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * رابط "شوف" من "لازم تتصرف" فيه #id المشكلة. التنقل داخل التطبيق ما بيحدّث CSS :target،
 * فهون منلاقي العنصر (بعد ما يوصل من السيرفر) ومنعلّمه بـ data-focus ومنوصله.
 */
export function FocusTarget() {
  const pathname = usePathname();
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const focus = () => {
      if (timer) clearInterval(timer);
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      let tries = 0;
      timer = setInterval(() => {
        const el = document.getElementById(id);
        if (!el && ++tries < 50) return;
        clearInterval(timer);
        if (!el) return;
        document.querySelectorAll("[data-focus]").forEach((e) => e.removeAttribute("data-focus"));
        el.setAttribute("data-focus", "");
        el.scrollIntoView({ block: "center" });
      }, 100);
    };
    focus();
    window.addEventListener("hashchange", focus);
    return () => {
      if (timer) clearInterval(timer);
      window.removeEventListener("hashchange", focus);
    };
  }, [pathname]);
  return null;
}
