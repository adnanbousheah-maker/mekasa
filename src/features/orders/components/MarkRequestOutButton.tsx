"use client";

import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { markRequestOutAction } from "../actions";

/**
 * مسؤول المصنع بيطلّع الطلبية كلها (أو الباقي منها) بكبسة: إخراج حقيقي من الأقدم، والفرع بيستلم فوراً.
 * IT بيطفي الزر من /admin/it.
 */
export function MarkRequestOutButton({ requestId, branchName }: { requestId: string; branchName: string }) {
  return (
    <ConfirmButton
      label="تم إخراج الطلبية"
      title={`طلبية ${branchName} طلعت؟`}
      confirmLabel="أيوا، طلعت"
      action={() => markRequestOutAction(requestId)}
    >
      كل الطلبية بتطلع زي ما انطلبت، من الدفعة الأقدم، وبتنقص من ستوك المصنع. الفرع بيشوفها فوراً
      وبيستلمها.
    </ConfirmButton>
  );
}
