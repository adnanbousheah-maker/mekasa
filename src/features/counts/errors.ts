const SAVE_FAILED = "ما انحفظ الجرد. تأكد من النت وجرب كمان مرة.";

/** رسالة واضحة: شو المشكلة وشو يعمل الموظف، مش بس "في رقم مش منطقي". */
export function countErrorMessage(error: { code?: string; hint?: string; message?: string }): string {
  const { code, hint, message = "" } = error;
  if (hint === "stale_count")
    return "في جرد ثاني انعمل هون بعد ما فتحت الشاشة. ارجع للرئيسية وافتح الجرد من جديد.";
  if (hint === "not_editable")
    return "عدّت ربع ساعة على الجرد (أو انعمل جرد بعده)، ما بينعدّل. احكي مع الإدارة.";
  if (code === "23505") return "هالجرد انعمل قبل. ارجع للرئيسية.";
  if (code === "42501") return "ما إلك صلاحية تجرد هون";
  if (message.includes("start time is out of range"))
    return "شاشة الجرد مفتوحة من زمان (أكثر من 12 ساعة). ارجع للرئيسية وافتح الجرد من جديد، والأرقام اللي كتبتها اكتبها مرة ثانية.";
  if (message.includes("production date must be within"))
    return "في دفعة تاريخها أقدم من شهرين أو بالمستقبل. شيل هالدفعة واختار رقم اليوم الصح.";
  if (message.includes("known product"))
    return "في صنف انوقف أو تغيّر من الإدارة وانت بتجرد. ارجع للرئيسية وافتح الجرد من جديد.";
  if (message.includes("does not belong here") || message.includes("sauces have no batches"))
    return "في صنف مش تبع هالجرد (مثلاً صوص أو تغليف بجرد الكيك). احكي مع الإدارة.";
  if (code === "23514") return "النظام ما قبل الجرد. صوّر الشاشة وابعتها للإدارة.";
  return SAVE_FAILED;
}
