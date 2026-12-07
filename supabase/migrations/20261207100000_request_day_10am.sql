-- 7 ديسمبر 2026: يوم الطلب بيخلص 10 الصبح (كان 5 متل يوم الجرد). طلب دابوق انبعت 6:10 الصبح وهو
-- طلبية الليلة اللي قبل (بتطلع من المصنع هاليوم)، فكان ينحسب على اليوم الجديد ويتجمّع مع طلب الليلة الجاية.
-- يوم الجرد ضل 5 الصبح. "بكرا" بالاقتراح = يوم الطلب + 1.

create or replace function private.request_day(ts timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select ((ts at time zone 'Asia/Amman') - interval '10 hours')::date
$$;

create function public.request_day_today()
returns date
language sql
stable
set search_path = ''
as $$
  select private.request_day(now())
$$;

revoke execute on function public.request_day_today() from public, anon;
grant execute on function public.request_day_today() to authenticated, service_role;

create or replace function public.branch_min_tomorrow(p_branch_id uuid)
returns table (product_id uuid, min_pieces int)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tomorrow_day smallint := public.day_number(public.request_day_today() + 1);
begin
  if not (
    private.is_admin()
    or (private.has_role('branch_staff') and private.my_location_id() = p_branch_id)
    or (private.has_role('dispatcher')
        and exists (select 1 from public.locations l where l.id = private.my_location_id() and l.kind = 'factory'))
  ) then
    raise exception 'you cannot see this branch' using errcode = 'insufficient_privilege';
  end if;

  return query
  select pl.product_id, coalesce(d.min_pieces, pl.min_pieces)
  from public.par_levels pl
  left join public.par_level_daily_min d
    on d.location_id = pl.location_id and d.product_id = pl.product_id and d.weekday = tomorrow_day
  where pl.location_id = p_branch_id
    and coalesce(d.min_pieces, pl.min_pieces) is not null;
end;
$$;

create or replace function public.branch_suggestions(p_branch_id uuid)
returns table (product_id uuid, stock_pieces int, par_pieces int, avg_pieces int, days_used int)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tomorrow date := public.request_day_today() + 1;
  days date[] := array[tomorrow - 7, tomorrow - 14, tomorrow - 21, tomorrow - 28];
begin
  if not (
    private.is_admin()
    or (private.has_role('branch_staff') and private.my_location_id() = p_branch_id)
    or (private.has_role('dispatcher')
        and exists (select 1 from public.locations l where l.id = private.my_location_id() and l.kind = 'factory'))
  ) then
    raise exception 'you cannot see this branch' using errcode = 'insufficient_privilege';
  end if;

  return query
  select p.id,
         coalesce((select sum(m.qty_pieces) from public.stock_movements m
                   where m.location_id = p_branch_id and m.product_id = p.id), 0)::int,
         pl.par_pieces,
         case when pd.days > 0 then ceil(greatest(0, pd.used) / pd.days::numeric)::int end,
         coalesce(pd.days, 0)
  from public.products p
  left join public.par_levels pl on pl.location_id = p_branch_id and pl.product_id = p.id
  left join lateral (
    select count(*)::int as days, -sum(x.adjusted) as used
    from (
      select c.business_date,
             sum(cl.qty_pieces) as counted,
             coalesce(sum((select sum(m.qty_pieces) from public.stock_movements m
                           where m.count_line_id = cl.id and m.movement_type = 'count_adjustment')), 0) as adjusted
      from public.stock_counts c
      join public.stock_count_lines cl on cl.count_id = c.id and cl.product_id = p.id
      where c.location_id = p_branch_id and c.status = 'confirmed' and not c.is_opening
        and c.business_date = any (days)
      group by c.business_date
    ) x
    where x.counted > 0 or x.adjusted <> 0
  ) pd on true
  where p.is_active
    and exists (select 1 from public.locations l where l.id = p_branch_id and l.kind = 'branch');
end;
$$;
