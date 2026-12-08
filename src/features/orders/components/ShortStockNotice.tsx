// تنبيه "الستوك ما بيكفي" بالشريط تحت. لما الأصناف كثار كان ياخذ نص الشاشة ويغطي اللي وراه،
// فصار سطر واحد بالعدد، والكبسة عليه بتفتح الأسماء (وكبسة ثانية بتسكّرها).
export function ShortStockNotice({
  items,
  tone,
  title,
}: {
  items: string[];
  tone: "warn" | "danger";
  title: (count: string) => string;
}) {
  if (items.length === 0) return null;
  const colors = tone === "warn" ? "bg-warn-soft text-warn-text" : "bg-danger-soft text-danger-text";
  const count = items.length === 1 ? "صنف واحد" : items.length === 2 ? "صنفين" : `${items.length} أصناف`;
  if (items.length === 1) {
    return (
      <p role="alert" className={`rounded-xl px-3 py-2 text-center text-sm font-semibold ${colors}`}>
        {title(items[0])}
      </p>
    );
  }
  return (
    <details role="alert" className={`group rounded-xl px-3 py-2 text-sm ${colors}`}>
      <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
        <span>{title(count)}</span>
        <span className="shrink-0 text-[13px] underline">
          <span className="group-open:hidden">شوف الأصناف</span>
          <span className="hidden group-open:inline">خبّي</span>
        </span>
      </summary>
      <p className="mt-1.5 leading-relaxed">{items.join("، ")}</p>
    </details>
  );
}
