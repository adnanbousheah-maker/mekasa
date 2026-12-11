import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireStaff } from "@/features/auth/session";
import { StaffHome } from "@/features/home/components/StaffHome";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { homeSummary } from "@/features/home/queries";

export default function HomePage() {
  // قراءة الجلسة لازم تكون جوا Suspense (cacheComponents)
  return (
    <Suspense fallback={<HomeLoading />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  const staff = await requireStaff();
  if (staff.roles.includes("admin") || staff.roles.includes("general_manager")) redirect("/admin");
  // المشتريات بدون موقع: رئيسيته هي المشتريات
  if (staff.roles.includes("purchasing") && !staff.location) redirect("/purchasing");
  // كل الرئيسية برحلة وحدة لقاعدة البيانات (home_summary)
  const h = await homeSummary(staff);
  return (
    <StaffHome
      staff={staff}
      now={new Date()}
      slot={h.slot}
      monthly={h.monthly}
      branch={h.branch}
      factory={h.factory}
      packaging={h.packaging}
      tasks={h.tasks}
      vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null}
      bell={
        <Suspense fallback={null}>
          <NotificationBell href="/notifications" count={h.unread} />
        </Suspense>
      }
    />
  );
}

function HomeLoading() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md items-center justify-center px-5">
      <span className="text-muted">لحظة…</span>
    </main>
  );
}
