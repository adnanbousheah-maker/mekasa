-- 27 ديسمبر 2026: نواقص طلبية اليوم بالرئيسية (للفرع وللمصنع)، مع خطة الإنتاج اليومي.
-- نفس نسخة 20261220100000 مع 'shortages' بجزء الفرع وجزء المصنع.
create or replace function public.home_summary(p_location uuid, p_roles text[])
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  kind text;
  s record;
  result jsonb;
  store record;
  short jsonb;
  at_branch boolean;
begin
  select l.kind::text into kind from public.locations l where l.id = p_location;
  select a.feature_tasks, a.preview_mode, a.feature_request_mark_out, a.returns_enabled
  into s from public.app_settings a limit 1;

  result := jsonb_build_object(
    'features', jsonb_build_object(
      'tasks', coalesce(s.feature_tasks, false),
      'previewMode', coalesce(s.preview_mode, true),
      'requestMarkOut', coalesce(s.feature_request_mark_out, false)
    ),
    'unread', (select count(*) from public.notifications n where n.read_at is null),
    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'scope', m.scope, 'time_of_day', m.time_of_day, 'done', m.done,
        'every_day', m.every_day, 'location_kind', l.kind, 'location_name', l.name
      ) order by m.time_of_day)
      from public.v_monthly_counts_today m
      join public.locations l on l.id = m.location_id
    ), '[]'::jsonb)
  );

  if p_location is not null and p_roles && array['branch_staff', 'storekeeper'] then
    result := result || jsonb_build_object('slot', (
      select jsonb_build_object('time_of_day', v.time_of_day, 'slot_at', v.slot_at, 'status', v.status)
      from public.v_count_slots_today v
      where v.location_id = p_location and v.status in ('due', 'late')
      order by v.slot_at desc
      limit 1
    ));
  end if;

  if coalesce(s.feature_tasks, false) and p_location is not null then
    result := result || jsonb_build_object('tasks', (
      select jsonb_build_object(
        'total', count(*),
        'done', count(*) filter (where t.status = 'done'),
        'late', count(*) filter (where t.status = 'late')
      )
      from public.v_tasks_today t
      where t.location_id = p_location and t.role::text = any (p_roles)
    ));
  end if;

  -- نواقص طلبية اليوم (27 ديسمبر): أصناف انطلبت من المصنع وطلع من طلبها إشي بس هي ما كملت.
  -- يوم الخطة: بعد 8 المسا الطلب لبكرا (planDay بـ src/features/orders/plan.ts).
  -- الفرع بيشوف نواقصه، والمصنع نواقص الطلبات اللي لسا مفتوحة.
  if kind in ('branch', 'factory') then
    at_branch := kind = 'branch';
    select coalesce(jsonb_agg(x.name_en order by x.sort_order, x.name_en), '[]'::jsonb) into short
    from (
      select distinct p.name_en, p.sort_order
      from public.stock_requests r
      join public.locations sl on sl.id = r.supplying_location_id and sl.kind = 'factory'
      join public.stock_request_lines l on l.request_id = r.id
      join public.products p on p.id = l.product_id
      where r.requested_at > now() - interval '2 days'
        and ((r.requested_at at time zone 'Asia/Amman') + interval '4 hours')::date
          = ((now() at time zone 'Asia/Amman') + interval '4 hours')::date
        and case when at_branch
          then r.requesting_location_id = p_location and r.status in ('partial', 'dispatched', 'received')
          else r.supplying_location_id = p_location and r.status = 'partial' end
        and exists (select 1 from public.dispatches d where d.request_id = r.id and d.status <> 'cancelled')
        and l.qty_pieces > (
          select coalesce(sum(dl.qty_pieces), 0)
          from public.dispatches d
          join public.dispatch_lines dl on dl.dispatch_id = d.id
          where d.request_id = r.id and d.status <> 'cancelled' and dl.product_id = l.product_id
        )
    ) x;
  end if;

  if kind = 'branch' then
    result := result || jsonb_build_object('branch', jsonb_build_object(
      'shortages', short,
      'incoming', (
        select count(*) from public.dispatches d
        where d.to_location_id = p_location and d.status = 'in_transit'
      ),
      -- مواد خام طلعت من المصنع ولسا الفرع ما استلمها (20 ديسمبر)
      'rawIncoming', (
        select count(*) from public.raw_requests r
        where r.branch_id = p_location and r.status = 'dispatched'
          and r.receipt_tracked and r.received_at is null
      ),
      'nearExpiry', coalesce((
        select jsonb_agg(p.name_en order by p.sort_order, p.name_en)
        from public.v_branch_stock_age a
        join public.v_products p on p.id = a.product_id
        where a.location_id = p_location and a.near_expiry
      ), '[]'::jsonb),
      'belowMin', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', p.name_en, 'qty', b.qty_pieces, 'min', b.min_pieces, 'piecesPerCake', p.effective_pieces_per_cake
        ) order by p.sort_order, p.name_en)
        from public.v_below_min b
        join public.v_products p on p.id = b.product_id
        where b.location_id = p_location
      ), '[]'::jsonb)
    ));
  elsif kind = 'factory' then
    result := result || jsonb_build_object('factory', jsonb_build_object(
      'shortages', short,
      'pendingRequests', (
        select count(*) from public.stock_requests r
        where r.supplying_location_id = p_location and r.status in ('sent', 'partial')
      ),
      'lastDay', coalesce((
        select jsonb_agg(jsonb_build_object(
          'productName', p.name_en, 'dayNumber', b.day_number, 'productionDate', b.production_date,
          'shelfLifeDays', coalesce(b.shelf_life_days, 7), 'frozen', coalesce(b.is_frozen, false),
          'qty', b.qty_pieces, 'piecesPerCake', p.effective_pieces_per_cake
        ) order by b.production_date, p.sort_order, p.name_en)
        from public.v_factory_batches b
        join public.v_products p on p.id = b.product_id
        where b.location_id = p_location and b.is_last_day and b.qty_pieces > 0
      ), '[]'::jsonb),
      -- أوامر شراء جاية اليوم (أو فات يومها) وطلبات الشراء اللي لسا ما انرد عليها
      'purchaseArriving', (
        select count(*) from public.purchase_orders o
        where o.location_id = p_location and o.status in ('sent', 'partly_received')
          and o.expected_on <= public.amman_today()
      ),
      'purchaseRequestsOpen', (
        select count(*) from public.purchase_requests r
        where r.location_id = p_location and r.status in ('sent', 'seen')
      ),
      'returnsEnabled', coalesce(s.returns_enabled, false),
      'openReturns', case when coalesce(s.returns_enabled, false) then (
        select count(*)
        from public.v_stock_by_product v
        join public.locations bin on bin.id = v.location_id
        where bin.kind = 'returns_bin' and bin.parent_location_id = p_location and v.qty_pieces > 0
      ) else 0 end,
      'rawBelowMin', coalesce((
        select jsonb_agg(rm.name order by rm.sort_order, rm.name)
        from public.v_raw_stock r
        join public.raw_materials rm on rm.id = r.material_id
        where r.below_min
      ), '[]'::jsonb),
      'belowMin', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', p.name_en, 'qty', b.qty_pieces, 'min', b.min_pieces, 'piecesPerCake', p.effective_pieces_per_cake
        ) order by p.sort_order, p.name_en)
        from public.v_below_min b
        join public.v_products p on p.id = b.product_id
        where b.location_id = p_location
      ), '[]'::jsonb)
    ));
  end if;

  if 'packaging_keeper' = any (p_roles) then
    select l.id, l.name into store
    from public.locations l
    where l.kind = 'packaging' and l.is_active
    order by l.sort_order, l.name
    limit 1;
    if store.id is not null then
      result := result || jsonb_build_object('packaging', jsonb_build_object(
        'storeName', store.name,
        'pending', (
          select count(*) from public.stock_requests r
          where r.supplying_location_id = store.id and r.status in ('sent', 'partial')
        )
      ));
    end if;
  end if;

  return result;
end;
$$;
