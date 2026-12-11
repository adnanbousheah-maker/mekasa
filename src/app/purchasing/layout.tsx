import { Suspense, type ReactNode } from "react";
import { StaffLoading } from "@/components/ui/StaffScreen";
import { requirePurchasing } from "@/features/auth/session";

// حساب المشتريات (11 ديسمبر): المشتريات، والأدمن والمدير العام بيشوفوا كمان.
// كل عملية على السيرفر بتتأكد لحالها، وRLS تحت الكل.
export default function PurchasingLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Suspense fallback={<StaffLoading />}>
      <PurchasingGate>{children}</PurchasingGate>
    </Suspense>
  );
}

async function PurchasingGate({ children }: { children: ReactNode }) {
  await requirePurchasing();
  return children;
}
