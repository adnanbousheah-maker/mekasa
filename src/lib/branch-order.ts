// ترتيب الفروع بالأوراق المطبوعة (طلب صاحب المشروع): الصويفية، دابوق، الجبيهة، وبعدين أي فرع جديد.
export const BRANCH_ORDER = ["الصويفية", "دابوق", "الجبيهة"];

/** مكان الفرع بالترتيب (الفرع اللي مش بالقائمة بالآخر). */
export function branchRank(name: string): number {
  const i = BRANCH_ORDER.indexOf(name.trim());
  return i === -1 ? BRANCH_ORDER.length : i;
}
