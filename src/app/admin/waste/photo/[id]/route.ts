import { NextResponse, type NextRequest } from "next/server";
import { canReadAll, getCurrentStaff } from "@/features/auth/session";
import { signedPhotoUrl } from "@/features/photos/queries";
import { wastePhotoPath } from "@/features/reports/queries";

// صورة تالف: الرابط المؤقت بينعمل بس لما حدا يكبس "شوف" (14 ديسمبر، متل الفواتير)،
// مش لكل صورة وقت فتح صفحة التالف.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getCurrentStaff();
  if (!staff || !canReadAll(staff)) return new NextResponse("Not found", { status: 404 });
  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Not found", { status: 404 });
  const path = await wastePhotoPath(id);
  const url = path ? await signedPhotoUrl("waste-photos", path) : null;
  if (!url) return new NextResponse("ما لقينا الصورة", { status: 404 });
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
