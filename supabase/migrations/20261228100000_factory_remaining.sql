-- 28 ديسمبر 2026: إنتاج اليوم = الحد الأدنى + نواقص الطلبية − المتبقي بعد إخراج الطلبيات.
-- المتبقي من دفعات الأيام اللي قبل بس (إنتاج اليوم نفسه مش متبقي، وإلا الخطة بتنزل كل ما انسجّل إنتاج)،
-- ومش منتهي بهاليوم، حسب الدفتر لآخر هاليوم بتوقيت عمّان.
--   dispatch_id فاضي = الموجود. dispatch_id معبّى = قديش طلع من هالدفعات بهالإخراج بهاليوم
--   (مشان اللي طلع بعد طلعة الصبح ينرجع للمتبقي، لأنه محسوب بالنواقص).
create function public.factory_remaining(p_date date)
returns table (product_id uuid, dispatch_id uuid, qty_pieces int)
language sql
stable
security invoker
set search_path = ''
as $$
  with moves as (
    select m.product_id, m.batch_id, m.qty_pieces, m.movement_type, m.dispatch_line_id, m.occurred_at
    from public.stock_movements m
    join public.batches b on b.id = m.batch_id
    join public.products p on p.id = b.product_id
    cross join public.app_settings s
    where m.location_id = (select l.id from public.locations l where l.kind = 'factory' order by l.created_at limit 1)
      and m.occurred_at < (p_date + 1)::timestamp at time zone 'Asia/Amman'
      and b.production_date < p_date
      and p_date - b.production_date < case
        when b.is_frozen then private.frozen_shelf_life()
        else coalesce(p.shelf_life_days, s.factory_shelf_life_days)
      end
  )
  select t.product_id, null::uuid, sum(t.qty)::int
  from (
    select m.product_id, m.batch_id, sum(m.qty_pieces) as qty
    from moves m
    group by m.product_id, m.batch_id
    having sum(m.qty_pieces) > 0
  ) t
  group by t.product_id
  union all
  select m.product_id, dl.dispatch_id, -sum(m.qty_pieces)::int
  from moves m
  join public.dispatch_lines dl on dl.id = m.dispatch_line_id
  where m.movement_type = 'dispatch_out'
    and m.occurred_at >= p_date::timestamp at time zone 'Asia/Amman'
  group by m.product_id, dl.dispatch_id;
$$;

revoke execute on function public.factory_remaining(date) from public, anon;
grant execute on function public.factory_remaining(date) to authenticated, service_role;
