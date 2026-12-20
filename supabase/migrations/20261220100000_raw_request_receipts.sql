-- 20 ديسمبر: الفرع بيستلم المواد الخام اللي طلعتله من المصنع (متل استلام الكيك).
-- المصنع بيطلّع (dispatch_raw_request، بينخصم من ستوك المواد بالمصنع متل قبل)، والفرع بيأكد شو
-- وصله فعلاً لكل مادة (receive_raw_request). الفروع ما إلها ستوك مواد خام، فالاستلام ما بيعمل حركة:
-- بس بيسجل شو وصل، والفرق بين اللي طلع واللي وصل بيطلع أحمر وتنبيه للأدمن (الكرون).
-- الطلبات اللي طلعت قبل هالميزة ما بتنطلب منها استلام (receipt_tracked = false).

alter type public.notification_kind add value if not exists 'raw_unreceived';
alter type public.notification_kind add value if not exists 'raw_receipt_diff';

alter table public.raw_requests
  add column receipt_tracked boolean not null default false,
  add column received_by uuid references public.staff (id),
  add column received_at timestamptz,
  add constraint raw_requests_received_after_dispatch check (received_at is null or status = 'dispatched'),
  add constraint raw_requests_received_pair check ((received_by is null) = (received_at is null));

-- كل طلب جديد (أو لسا ما طلع) بينطلب استلامه
alter table public.raw_requests alter column receipt_tracked set default true;
update public.raw_requests set receipt_tracked = true where status = 'sent';

alter table public.raw_request_lines
  add column received_qty_base numeric(12, 3)
    check (received_qty_base is null or (received_qty_base >= 0 and received_qty_base <= 10000));

create index raw_requests_unreceived_idx on public.raw_requests (closed_at)
  where status = 'dispatched' and receipt_tracked and received_at is null;

-- ─── الفرع بيستلم (الكمية اللي وصلت لكل سطر، فاضي = متل اللي طلع) ────────
create function public.receive_raw_request(p_request_id uuid, p_lines jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  req public.raw_requests;
  line public.raw_request_lines;
  got numeric;
begin
  select * into req from public.raw_requests r where r.id = p_request_id for update;
  if req.id is null or req.status <> 'dispatched' or req.received_at is not null then
    raise exception 'the order is not on the way' using errcode = 'check_violation', hint = 'not_in_transit';
  end if;
  if not (private.is_active_staff() and private.has_role('branch_staff') and private.my_location_id() = req.branch_id) then
    raise exception 'only the branch receives its order' using errcode = 'insufficient_privilege';
  end if;

  for line in select * from public.raw_request_lines l where l.request_id = req.id loop
    got := coalesce(
      (select (x ->> 'received')::numeric from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) x
       where (x ->> 'line_id')::uuid = line.id),
      line.sent_qty_base,
      0
    );
    if got < 0 or got > 10000 then
      raise exception 'the quantity is not valid' using errcode = 'check_violation';
    end if;
    update public.raw_request_lines set received_qty_base = got where id = line.id;
  end loop;

  update public.raw_requests set received_by = caller, received_at = now() where id = req.id;
end;
$$;

revoke execute on function public.receive_raw_request(uuid, jsonb) from public, anon;
grant execute on function public.receive_raw_request(uuid, jsonb) to authenticated;

-- ─── رئيسية الفرع: عدد طلبات المواد الخام اللي بالطريق ────────────────
-- نفس home_summary (20261211100100) مع rawIncoming للفرع.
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

  if kind = 'branch' then
    result := result || jsonb_build_object('branch', jsonb_build_object(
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
