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

// رئيسية المشتريات: أربع كروت بأرقام كبيرة، كلها من purchasing_summary (طلب واحد)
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
        <Card
          href="/purchasing/requests"
          label="طلبات من المستودع"
          n={s.newRequests}
          tone={s.urgentRequests ? "danger" : s.newRequests ? "warn" : "ok"}
          note={s.urgentRequests ? `${s.urgentRequests} عاجل` : undefined}
        />
        <Card href="/purchasing/orders" label="أوامر مفتوحة" n={s.openOrders} tone="info" />
        <Card
          href="/purchasing/orders?late=1"
          label="متأخرة"
          n={s.lateOrders}
          tone={s.lateOrders ? "danger" : "ok"}
        />
      </div>
      <Link
        href="/purchasing/orders/new"
        className="flex h-14 items-center justify-center rounded-[14px] bg-ink text-lg font-semibold text-white"
      >
        + أمر شراء جديد
      </Link>
      {s.drafts > 0 && (
        <Link href="/purchasing/orders?status=draft" className="text-center text-sm underline">
          {s.drafts === 1 ? "في مسودة وحدة ما انبعتت" : `في ${s.drafts} مسودات ما انبعتت`}
        </Link>
      )}
      <nav aria-label="المشتريات" className="flex flex-col gap-2">
        <Row href="/purchasing/receipts">شو استلم المستودع</Row>
        <Row href="/purchasing/orders">كل أوامر الشراء</Row>
        <Row href="/purchasing/requests?all=1">كل طلبات المستودع</Row>
        <Row href="/purchasing/suppliers">الموردين</Row>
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
  danger: "border-danger-line bg-danger-soft text-danger-text",
};

function Card({
  href,
  label,
  n,
  tone,
  note,
}: {
  href: string;
  label: string;
  n: number;
  tone: keyof typeof TONES;
  note?: string;
}) {
  return (
    <Link
      href={href}
      className={`flex min-h-28 flex-col justify-between rounded-2xl border p-4 ${TONES[tone]}`}
    >
      <span className="text-[15px] font-semibold">{label}</span>
      <span className="flex items-baseline gap-2">
        <b className="text-4xl tabular-nums">{n}</b>
        {note && <span className="text-sm font-bold">{note}</span>}
      </span>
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
