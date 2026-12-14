import { NextResponse, type NextRequest } from "next/server";
import { canPurchase, canReadAll, getCurrentStaff } from "@/features/auth/session";
import { signedPhotoUrl } from "@/features/photos/queries";
import { receiptInvoicePath } from "@/features/raw/queries";

// فاتورة استلام: الرابط المؤقت (10 دقايق) بينعمل بس لما حدا يكبس "شوف الفاتورة"،
// مش لكل فاتورة وقت فتح التقرير (10 ديسمبر، مشان السرعة).
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getCurrentStaff();
  if (!staff || !(canReadAll(staff) || canPurchase(staff)))
    return new NextResponse("Not found", { status: 404 });
  const { id } = await params;
  const movementId = Number(id);
  if (!Number.isSafeInteger(movementId) || movementId <= 0) {
    return new NextResponse("Not found", { status: 404 });
  }
  const path = await receiptInvoicePath(movementId);
  const url = path ? await signedPhotoUrl("invoices", path) : null;
  if (!url) return new NextResponse("ما لقينا الفاتورة", { status: 404 });
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
