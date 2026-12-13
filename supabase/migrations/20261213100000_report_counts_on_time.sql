-- 13 ديسمبر 2026 (طلب صاحب المشروع): الجرد "بوقته" إذا انعمل قبل الموعد أو بمهلة التأخير،
-- حتى لو بدري كثير وما انربط بالموعد. الجرد بيتعدّ مرة لكل يوم (أول جرد باليوم).
create or replace function public.report_locations(p_from date, p_to date)
returns table (
  location_id uuid,
  consumed_cakes numeric,
  consumed_loose int,
  waste_cakes numeric,
  waste_loose int,
  received_cakes numeric,
  received_loose int,
  produced_cakes numeric,
  produced_loose int,
  dispatched_cakes numeric,
  dispatched_loose int,
  counts_expected int,
  counts_done int,
  counts_on_time int,
  receipt_lines int,
  receipt_diffs int,
  impossible_lines int
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  since timestamptz := (p_from::timestamp at time zone 'Asia/Amman');
  until timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Amman');
  today date := public.count_day_today();
begin
  perform private.report_range_ok(p_from, p_to);
  return query
  with cake as (
    select p.id, p.effective_pieces_per_cake as ppc from public.v_products p where p.kind = 'cake'
  ),
  moves as (
    select m.location_id, m.movement_type, m.qty_pieces, c.ppc
    from public.stock_movements m
    join cake c on c.id = m.product_id
    where m.occurred_at >= since and m.occurred_at < until
      and m.movement_type in ('receipt_in', 'production', 'dispatch_out')
  ),
  move_sums as (
    select
      m.location_id,
      sum(case when m.movement_type = 'receipt_in' and m.ppc is not null then m.qty_pieces::numeric / m.ppc else 0 end) as received_cakes,
      sum(case when m.movement_type = 'receipt_in' and m.ppc is null then m.qty_pieces else 0 end)::int as received_loose,
      sum(case when m.movement_type = 'production' and m.ppc is not null then m.qty_pieces::numeric / m.ppc else 0 end) as produced_cakes,
      sum(case when m.movement_type = 'production' and m.ppc is null then m.qty_pieces else 0 end)::int as produced_loose,
      sum(case when m.movement_type = 'dispatch_out' and m.ppc is not null then -m.qty_pieces::numeric / m.ppc else 0 end) as dispatched_cakes,
      sum(case when m.movement_type = 'dispatch_out' and m.ppc is null then -m.qty_pieces else 0 end)::int as dispatched_loose
    from moves m
    group by m.location_id
  ),
  consumed as (
    select v.location_id,
      sum(case when c.ppc is not null then v.consumed_pieces::numeric / c.ppc else 0 end) as cakes,
      sum(case when c.ppc is null then v.consumed_pieces else 0 end)::int as loose
    from public.v_count_consumption v
    join cake c on c.id = v.product_id
    where v.business_date between p_from and p_to
    group by v.location_id
  ),
  waste as (
    select w.location_id,
      sum(case when c.ppc is not null then w.qty_pieces::numeric / c.ppc else 0 end) as cakes,
      sum(case when c.ppc is null then w.qty_pieces else 0 end)::int as loose
    from public.waste_records w
    join cake c on c.id = w.product_id
    where w.occurred_at >= since and w.occurred_at < until
    group by w.location_id
  ),
  -- المواعيد المتوقعة: كل موعد فعّال × كل يوم بالفترة من يوم ما انعمل لحد اليوم
  expected as (
    select s.location_id, count(*)::int as n
    from public.count_schedules s
    cross join generate_series(p_from, least(p_to, today), interval '1 day') d
    where s.is_active and d::date >= private.count_day(s.created_at)
      -- الموعد لسا ما إجا (اليوم) ما بينحسب
      and private.slot_at(d::date, s.time_of_day) <= now()
    group by s.location_id
  ),
  -- لكل يوم: أول جرد كيك مؤكد بالموقع. "بوقته" = بلّش قبل الموعد (أو بمهلة التأخير بعده)،
  -- مهما كان بدري ومهما كان مربوط بموعد أو لا (12 ديسمبر: المصنع بيجرد العصر قبل موعد 5).
  counts as (
    select x.location_id,
      count(*)::int as done,
      count(*) filter (
        where x.first_at <= (
          select max(private.slot_at(x.business_date, s.time_of_day))
          from public.count_schedules s
          where s.location_id = x.location_id and s.is_active
        ) + make_interval(mins => (select a.count_late_after_minutes from public.app_settings a))
      )::int as on_time
    from (
      select c.location_id, c.business_date, min(c.started_at) as first_at
      from public.stock_counts c
      where c.status = 'confirmed' and c.scope = 'stock' and c.business_date between p_from and p_to
      group by c.location_id, c.business_date
    ) x
    group by x.location_id
  ),
  receipts as (
    select r.location_id,
      count(*)::int as lines,
      count(*) filter (where rl.qty_pieces <> dl.qty_pieces)::int as diffs
    from public.receipt_lines rl
    join public.receipts r on r.id = rl.receipt_id
    join public.dispatch_lines dl on dl.id = rl.dispatch_line_id
    where r.received_at >= since and r.received_at < until
    group by r.location_id
  ),
  impossible as (
    select v.location_id, sum(v.impossible_lines)::int as n
    from public.v_count_list v
    where v.business_date between p_from and p_to and v.scope = 'stock'
    group by v.location_id
  )
  select
    l.id,
    round(coalesce(co.cakes, 0), 1), coalesce(co.loose, 0),
    round(coalesce(w.cakes, 0), 1), coalesce(w.loose, 0),
    round(coalesce(ms.received_cakes, 0), 1), coalesce(ms.received_loose, 0),
    round(coalesce(ms.produced_cakes, 0), 1), coalesce(ms.produced_loose, 0),
    round(coalesce(ms.dispatched_cakes, 0), 1), coalesce(ms.dispatched_loose, 0),
    coalesce(e.n, 0), coalesce(ct.done, 0), coalesce(ct.on_time, 0),
    coalesce(rc.lines, 0), coalesce(rc.diffs, 0),
    coalesce(i.n, 0)
  from public.locations l
  left join move_sums ms on ms.location_id = l.id
  left join consumed co on co.location_id = l.id
  left join waste w on w.location_id = l.id
  left join expected e on e.location_id = l.id
  left join counts ct on ct.location_id = l.id
  left join receipts rc on rc.location_id = l.id
  left join impossible i on i.location_id = l.id
  where l.is_active and l.kind in ('branch', 'factory') and private.can_see_location(l.id)
  order by l.kind desc, l.name;
end;
$$;
