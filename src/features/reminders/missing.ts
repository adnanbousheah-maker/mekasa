// "صنف منسي" (15 ديسمبر، قرار صاحب المشروع): الإشعار كان يطلع بـ 9 من كل 10 طلبات، لأنه الفرع
// غالباً بيترك الصنف عن قصد. هلا الإشعار للأدمن بس إذا الفرق كبير: 3 كيكات وأكثر للصنف اللي إله
// كيكة، أو 5 وحدات وأكثر للي بالقطعة (تشيز كيك، تيراميسو، صوص). تنبيه الموظف بشاشة الطلب ما تغيّر،
// والطلب بلوحة الإدارة لسا بيعرض كل الأصناف المنسية.

const BIG_MISS_CAKES = 3;
const BIG_MISS_UNITS = 5;

export function isBigMiss(
  suggestedPieces: number,
  product: { sell_mode: string | null; effective_pieces_per_cake: number | null },
): boolean {
  const perCake = product.effective_pieces_per_cake;
  if (product.sell_mode === "pieces_only" || !perCake) return suggestedPieces >= BIG_MISS_UNITS;
  return suggestedPieces >= BIG_MISS_CAKES * perCake;
}
