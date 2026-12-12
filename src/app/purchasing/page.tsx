import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";
import { StaffLoading, StaffScreen } from "@/components/ui/StaffScreen";
import { LogoutButton } from "@/features/auth/components/LogoutButton";
import { requirePurchasing } from "@/features/auth/session";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { purchasingSummary } from "@/features/purchasing/queries";
import { EnableNotifications } from "@/features/reminders/components/EnableNotifications";
import { greetingFor } from "@/lib/time";

// رئيسية المشتريات: النواقص واللي بانتظار الاستلام، وسجّل شراء (purchasing_summary، طلب واحد)
export default function PurchasingHomePage() {
  return (
    <Suspense fallback={<StaffLoading />}>
      <PurchasingHome />
    </Suspense>
  );
}

async function PurchasingHome() {
  const staff = await requirePurchasing();
  const s = await purchasingSummary();
  return (
    <StaffScreen>
      <header className="flex items-center gap-3">
        <Logo />
        <span className="flex grow flex-col">
          <span className="text-sm text-muted">{greetingFor(new Date())}</span>
          <strong className="text-lg">{staff.fullName}</strong>
        </span>
        <NotificationBell href="/notifications" count={s.unread} />
      </header>
      <h1 className="text-xl font-bold">المشتريات</h1>
      <div className="grid grid-cols-2 gap-2.5">
        <Card href="/purchasing/shortages" label="نواقص" n={s.shortages} tone={s.shortages ? "warn" : "ok"} />
        <Card href="/purchasing/orders" label="بانتظار الاستلام" n={s.openOrders} tone="info" />
      </div>
      <Link
        href="/purchasing/orders/new"
        className="flex h-14 items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white"
      >
        + سجّل شراء
      </Link>
      <nav aria-label="المشتريات" className="flex flex-col gap-2">
        <Row href="/purchasing/orders?status=done">كل المشتريات</Row>
        <Row href="/purchasing/receipts">شو استلم المستودع</Row>
      </nav>
      <div className="grow" />
      <EnableNotifications vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null} />
      <LogoutButton className="self-center" />
    </StaffScreen>
  );
}

const TONES = {
  ok: "border-line bg-surface",
  info: "border-info bg-info-soft text-info-text",
  warn: "border-warn-line bg-warn-soft text-warn-text",
};

function Card({
  href,
  label,
  n,
  tone,
}: {
  href: string;
  label: string;
  n: number;
  tone: keyof typeof TONES;
}) {
  return (
    <Link
      href={href}
      className={`flex min-h-28 flex-col justify-between rounded-2xl border p-4 ${TONES[tone]}`}
    >
      <span className="text-[15px] font-semibold">{label}</span>
      <b className="text-4xl tabular-nums">{n}</b>
    </Link>
  );
}

function Row({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="flex h-14 items-center justify-between rounded-[14px] border border-line bg-surface px-4 font-semibold"
    >
      {children}
      <span aria-hidden>‹</span>
    </Link>
  );
}
