import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { canonicalRedirect } from "@/lib/canonical-host";

export async function proxy(request: NextRequest) {
  // الرابط القديم بيحوّل على الدومين الرسمي (نفس الصفحة)
  const target = canonicalRedirect(
    request.headers.get("host"),
    request.nextUrl.pathname,
    request.nextUrl.search,
  );
  if (target) return NextResponse.redirect(target, 308);
  return updateSession(request);
}

export const config = {
  // كل شي إلا ملفات Next الثابتة والصور واللوجو
  // التحميل المسبق للروابط (next-router-prefetch) بيجيب هيكل الصفحة الثابت بس، بدون بيانات الموظف،
  // فما بيمر من هون: كل شاشة كانت تطلّع ~14 تشغيل للـ proxy بس للتحميل المسبق. docs/perf-2026-12.md
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|logo.png|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
