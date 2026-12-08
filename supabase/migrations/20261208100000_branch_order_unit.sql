-- 8 ديسمبر 2026: الفروع بتطلب بعض المواد الخام بتعبئة (الحليب السائل بالكرتونة، مش باللتر).
-- الأدمن بيختار لكل مادة "بتنطلب بـ": الوحدة الأساسية (فراغ) أو وحدة من تعبئاتها.
-- الطلب لسا بينحفظ بالوحدة الأساسية (qty_base)، بس لازم يكون عدد كامل من التعبئة.
-- بدون FK مشان ما يصير في علاقتين بين raw_materials و raw_material_units (PostgREST بيحتار
-- بـ raw_material_units(...) بكل الاستعلامات)؛ الـ trigger بيتأكد إنها تعبئة لنفس المادة.
alter table public.raw_materials add column branch_order_unit_id uuid;

create function private.check_branch_order_unit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.branch_order_unit_id is not null and not exists (
    select 1 from public.raw_material_units u
    where u.id = new.branch_order_unit_id and u.material_id = new.id and u.is_active
  ) then
    raise exception 'the order unit must be an active unit of this material' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger raw_materials_branch_order_unit
  before insert or update of branch_order_unit_id on public.raw_materials
  for each row execute function private.check_branch_order_unit();

-- طلب الفرع لازم يكون عدد كامل من تعبئة الطلب (مثلاً 4 كراتين = 48 لتر، مش 50)
create function private.check_raw_request_line_unit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  factor numeric;
begin
  select u.factor_to_base into factor
  from public.raw_materials m
  join public.raw_material_units u on u.id = m.branch_order_unit_id
  where m.id = new.material_id;
  if factor is not null and factor > 0 and mod(new.qty_base, factor) <> 0 then
    raise exception 'order whole packs of this material' using errcode = 'check_violation', hint = 'whole_packs';
  end if;
  return new;
end;
$$;

create trigger raw_request_lines_whole_packs
  before insert on public.raw_request_lines
  for each row execute function private.check_raw_request_line_unit();
