import Link from "next/link";
import { Suspense } from "react";
import { AdminLoading } from "@/components/ui/AdminLoading";
import { PageHeader } from "@/features/admin/components/AdminBits";
import { requireItAdmin } from "@/features/auth/session";
import type { DisplayList } from "@/features/it/actions";
import { DisplayOrder } from "@/features/it/components/DisplayOrder";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

const LISTS: { key: DisplayList; label: string }[] = [
  { key: "raw", label: "المواد الأولية" },
  { key: "cake", label: "الكيك" },
  { key: "sauce", label: "الصوصات" },
  { key: "packaging", label: "التغليف" },
];

// سوبر أدمن IT: ترتيب المواد والأصناف بكل الشاشات
export default function DisplayOrderPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Order searchParams={searchParams} />
    </Suspense>
  );
}

async function Order({ searchParams }: { searchParams: SearchParams }) {
  await requireItAdmin();
  const { list: param } = await searchParams;
  const list = LISTS.find((l) => l.key === param)?.key ?? "raw";
  const supabase = await createClient();
  let items: { id: string; name: string; sub: string | null }[];
  if (list === "raw") {
    const { data, error } = await supabase
      .from("raw_materials")
      .select("id, code, name, base_unit")
      .eq("is_active", true)
      .order("sort_order")
      .order("name");
    if (error) throw new Error(`Could not load the materials: ${error.message}`);
    items = data.map((m) => ({
      id: m.id,
      name: m.name,
      sub: [m.code, m.base_unit].filter(Boolean).join(" · "),
    }));
  } else {
    const { data, error } = await supabase
      .from("products")
      .select("id, name_en, name_ar")
      .eq("kind", list)
      .eq("is_active", true)
      .order("sort_order")
      .order("name_en");
    if (error) throw new Error(`Could not load the products: ${error.message}`);
    items = data.map((p) => ({ id: p.id, name: p.name_ar || p.name_en, sub: p.name_ar ? p.name_en : null }));
  }
  return (
    <>
      <PageHeader title="ترتيب العرض" subtitle="الترتيب هون بيمشي بالجرد والطلب والإخراج ولوحة الإدارة" />
      <div className="flex flex-col gap-4">
        <Link href="/admin/it" className="self-start text-sm font-semibold underline">
          → رجوع لصفحة IT
        </Link>
        <nav aria-label="شو بدك ترتّب" className="flex flex-wrap gap-2">
          {LISTS.map((l) => (
            <Link
              key={l.key}
              href={`/admin/it/order?list=${l.key}`}
              aria-current={l.key === list ? "page" : undefined}
              className={`flex h-11 items-center rounded-xl border px-4 font-semibold ${l.key === list ? "border-ink bg-ink text-white" : "border-line-strong bg-surface"}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-muted">
          الشاشات اللي بتجمّع حسب التصنيف (متل الطلب بالفرع) بتمشي على هالترتيب جوا كل تصنيف.
        </p>
        <DisplayOrder key={list} list={list} items={items} />
      </div>
    </>
  );
}
