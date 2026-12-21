-- 21 ديسمبر: أسعار المواد الأولية، مشان قيمة الستوك. للأدمن والمدير العام بس.
-- السعر بينكتب بالتعبئة اللي الناس بتشتري فيها (شوال، كرتونة…) أو بالوحدة الأساسية،
-- وبينحفظ معه سعر الوحدة الأساسية وقتها. append-only: آخر سعر لكل مادة هو المعتمد،
-- والقديم بيضل للتاريخ.

create table public.raw_material_prices (
  id bigint generated always as identity primary key,
  material_id uuid not null references public.raw_materials (id),
  unit_id uuid references public.raw_material_units (id),
  price numeric(12, 3) not null check (price >= 0 and price <= 100000),
  price_per_base numeric(14, 6) not null check (price_per_base >= 0),
  set_by uuid references public.staff (id),
  set_at timestamptz not null default now()
);

create index raw_material_prices_latest_idx on public.raw_material_prices (material_id, set_at desc, id desc);

alter table public.raw_material_prices enable row level security;
revoke all on public.raw_material_prices from anon;
revoke insert, update, delete on public.raw_material_prices from authenticated;

create policy "managers read raw material prices" on public.raw_material_prices
  for select to authenticated using ((select private.can_read_all()));

-- آخر سعر لكل مادة
create view public.v_raw_material_prices
with (security_invoker = true) as
select distinct on (p.material_id)
  p.material_id,
  p.unit_id,
  u.unit_name,
  p.price,
  p.price_per_base,
  p.set_at,
  p.set_by
from public.raw_material_prices p
left join public.raw_material_units u on u.id = p.unit_id
order by p.material_id, p.set_at desc, p.id desc;

grant select on public.v_raw_material_prices to authenticated;
revoke all on public.v_raw_material_prices from anon;

-- p_unit = null يعني السعر للوحدة الأساسية. الأدمن بس.
create function public.set_raw_material_price(p_material uuid, p_unit uuid, p_price numeric)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  per_base numeric;
  v_id bigint;
begin
  if not private.is_admin() then
    raise exception 'only the admin sets prices' using errcode = '42501';
  end if;
  if p_price is null or p_price < 0 or p_price > 100000 then
    raise exception 'invalid price' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.raw_materials m where m.id = p_material) then
    raise exception 'unknown material' using errcode = 'check_violation';
  end if;
  -- raw_to_base بتتأكد إنه التعبئة لنفس المادة
  per_base := p_price / private.raw_to_base(p_material, p_unit, 1);
  insert into public.raw_material_prices (material_id, unit_id, price, price_per_base, set_by)
  values (p_material, p_unit, p_price, round(per_base, 6), (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.set_raw_material_price(uuid, uuid, numeric) from public, anon;
grant execute on function public.set_raw_material_price(uuid, uuid, numeric) to authenticated;
