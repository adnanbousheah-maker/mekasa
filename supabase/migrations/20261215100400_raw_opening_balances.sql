-- المرحلة 2.5 (خطة 13 ديسمبر): تقرير المواد الأولية كان يقرأ الدفتر كله (صفحات 1000) عشان يحسب
-- أول الفترة. هلا قاعدة البيانات بتجمع اللي قبل الفترة، والتطبيق بيقرأ حركات الفترة بس.
-- security invoker: RLS على raw_movements بتحدد مين بيشوف شو.
create function public.raw_opening_balances(p_before timestamptz)
returns table (material_id uuid, qty_base numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select m.material_id, sum(m.qty_base)
  from public.raw_movements m
  where m.occurred_at < p_before
  group by m.material_id
$$;

revoke execute on function public.raw_opening_balances(timestamptz) from public, anon;
grant execute on function public.raw_opening_balances(timestamptz) to authenticated;
