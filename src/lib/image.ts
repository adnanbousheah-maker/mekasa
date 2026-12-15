// الصور بتنضغط بالجوال قبل الرفع: صورة الكاميرا 4–8MB. الرفع على نت الفروع بطيء، فالحجم صغير قد ما بنقدر
// والأرقام بتضل واضحة (25 نوفمبر: كانت 2000px و85%، تقريباً 1MB).
// - صورة فورم الجرد (Claude بيقرأ أرقام مكتوبة بخط اليد): 1800px و78%، تقريباً 300–450KB.
// - باقي الصور (الفاتورة، المهام): 1600px و72%، ونص الفاتورة بيضل مقروء.
// - صور التالف (15 ديسمبر، قرار صاحب المشروع): 1280px و65%، بس لازم يبين شو انكسر.
// 15 ديسمبر: الصور بتنحفظ WebP (أخف من JPEG بحوالي الربع لنفس الوضوح). الجوال اللي ما بيقدر يعمل WebP
// (آيفون قديم) بيرجعله المتصفح PNG، فبنرجع لـ JPEG. صورة الفورم بتضل JPEG (قراءة Claude مجرّبة عليها).

const MAX_PHOTO_SIDE = 1600;
const PHOTO_QUALITY = 0.72;
export const WASTE_PHOTO_SIDE = 1280;
export const WASTE_PHOTO_QUALITY = 0.65;

export type PhotoFormat = "image/webp" | "image/jpeg";

/** اسم الملف حسب نوعه، للرفع. */
export function photoFileName(base: string, type: string): string {
  return `${base}.${type === "image/webp" ? "webp" : "jpg"}`;
}
export const FORM_PHOTO_SIDE = 1800;
export const FORM_PHOTO_QUALITY = 0.78;

/** المقاس الجديد مع الحفاظ على النسبة. ما بنكبّر صورة صغيرة. */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export async function compressImage(
  file: Blob,
  maxSide = MAX_PHOTO_SIDE,
  quality = PHOTO_QUALITY,
  format: PhotoFormat = "image/webp",
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const size = fitWithin(bitmap.width, bitmap.height, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  const encode = (type: PhotoFormat) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  if (format === "image/webp") {
    const webp = await encode("image/webp");
    if (webp && webp.type === "image/webp") return webp;
  }
  const jpeg = await encode("image/jpeg");
  if (!jpeg) throw new Error("Could not encode the photo");
  return jpeg;
}
