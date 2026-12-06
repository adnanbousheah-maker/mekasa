/** الحروف اللي الفرع طلبها مع الطلبية (بدون عدد). */
export function RequestLetters({ letters, className = "" }: { letters: string | null; className?: string }) {
  if (!letters) return null;
  return (
    <div
      role="note"
      aria-label="الحروف المطلوبة"
      className={`flex flex-wrap items-center gap-2 rounded-xl bg-quiet px-3 py-2 ${className}`}
    >
      <span className="font-semibold">حروف</span>
      <span dir="ltr" className="font-latin text-lg font-semibold tracking-widest">
        {letters.split("").join(" ")}
      </span>
    </div>
  );
}
