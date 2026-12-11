"use client";

import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { cancelPurchaseRequestAction } from "../actions";

export function CancelPurchaseRequest({ id }: { id: string }) {
  return (
    <ConfirmButton
      label="الغِ الطلب"
      title="إلغاء طلب الشراء"
      confirmLabel="أيوا، الغيه"
      action={() => cancelPurchaseRequestAction(id)}
    >
      الطلب رح ينلغى والمشتريات ما رح يشتغل عليه.
    </ConfirmButton>
  );
}
