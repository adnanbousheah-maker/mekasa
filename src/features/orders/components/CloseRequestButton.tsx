"use client";

import { ConfirmButton } from "@/components/ui/ConfirmButton";
import { closeRequestAction } from "../actions";

/** طلب طلع جزء منه: "سكّر الطلب" يعني الباقي ما رح يطلع (بدونها بيتسكّر لحاله آخر اليوم). */
export function CloseRequestButton({ requestId, branchName }: { requestId: string; branchName: string }) {
  return (
    <ConfirmButton
      label="سكّر الطلب"
      title={`سكّر طلب ${branchName}؟`}
      confirmLabel="أيوا، سكّره"
      action={() => closeRequestAction(requestId)}
    >
      الباقي من الطلب ما رح يطلع، والطلب بيختفي من هون.
    </ConfirmButton>
  );
}
