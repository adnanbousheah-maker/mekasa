-- 7 ديسمبر 2026: سوبر أدمن IT بيرتّب المواد الأولية والأصناف (كيك، صوصات، تغليف) زي ما بده يشوفهم.
-- الترتيب = sort_order، وبيمشي بكل الشاشات (الجرد، الطلب، الإخراج، لوحة الإدارة).
-- p_ids = القائمة كاملة بالترتيب الجديد، وبنحط 1، 2، 3… للي تغيّر بس (التغيير بسجل التعديلات).

create function public.it_set_display_order(p_list text, p_ids uuid[])
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  wrong int;
  changed int := 0;
begin
  if not private.is_it_admin() then
    raise exception 'only IT can reorder' using errcode = 'insufficient_privilege';
  end if;
  if p_list is null or p_list not in ('raw', 'cake', 'sauce', 'packaging') then
    raise exception 'unknown list' using errcode = 'check_violation';
  end if;
  if p_ids is null or cardinality(p_ids) = 0
     or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception 'the order is empty or repeats an item' using errcode = 'check_violation';
  end if;

  perform set_config('mekasa.change_reason', 'ترتيب العرض (IT)', true);

  if p_list = 'raw' then
    select count(*) into wrong from unnest(p_ids) x
    where not exists (select 1 from public.raw_materials m where m.id = x);
    if wrong > 0 then
      raise exception 'an item is not in this list' using errcode = 'check_violation';
    end if;
    update public.raw_materials m set sort_order = o.pos
    from unnest(p_ids) with ordinality o(id, pos)
    where m.id = o.id and m.sort_order is distinct from o.pos;
    get diagnostics changed = row_count;
  else
    select count(*) into wrong from unnest(p_ids) x
    where not exists (select 1 from public.products p where p.id = x and p.kind::text = p_list);
    if wrong > 0 then
      raise exception 'an item is not in this list' using errcode = 'check_violation';
    end if;
    update public.products p set sort_order = o.pos
    from unnest(p_ids) with ordinality o(id, pos)
    where p.id = o.id and p.sort_order is distinct from o.pos;
    get diagnostics changed = row_count;
  end if;
  return changed;
end;
$$;

revoke execute on function public.it_set_display_order(text, uuid[]) from public, anon;
grant execute on function public.it_set_display_order(text, uuid[]) to authenticated;
