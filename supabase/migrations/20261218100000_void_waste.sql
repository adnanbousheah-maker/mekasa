-- إلغاء تالف (الأدمن بس، مع سبب). نفس فكرة void_production: سجل التالف بيضل،
-- بينضاف صف بـ waste_voids وحركة معاكسة وقت التالف، والعكس على أول جرد مؤكد بعده
-- (فالستوك بعد آخر جرد بيضل متل ما انعدّ). التقارير ما بتحسب التالف الملغي.
-- جدول لحاله لأن document_voids عليه قيد على النوع (ما منغيّر القيود).

create table public.waste_voids (
  waste_record_id uuid primary key references public.waste_records (id),
  location_id uuid not null references public.locations (id),
  reason text not null check (length(trim(reason)) between 3 and 300),
  voided_by uuid not null references public.staff (id),
  voided_at timestamptz not null default now(),
  reversal_audit_id bigint
);

alter table public.waste_voids enable row level security;

create policy "staff read waste voids of their locations" on public.waste_voids
  for select to authenticated
  using (location_id = any ((select private.visible_location_ids())::uuid[]));

create trigger waste_voids_append_only
  before update or delete on public.waste_voids
  for each row execute function private.forbid_modification();

revoke insert, update, delete on public.waste_voids from anon, authenticated;

create or replace function private.waste_voided(p_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.waste_voids v where v.waste_record_id = p_id);
$$;

revoke all on function private.waste_voided(uuid) from public, anon;
grant execute on function private.waste_voided(uuid) to authenticated;

create or replace function public.void_waste(p_waste_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  w public.waste_records;
  reason text := trim(coalesce(p_reason, ''));
  audit_id bigint;
  m record;
begin
  if not private.is_admin() then
    raise exception 'only the admin can cancel a waste record' using errcode = 'insufficient_privilege', hint = 'not_allowed';
  end if;
  select * into w from public.waste_records x where x.id = p_waste_id for update;
  if w.id is null then
    raise exception 'unknown waste record' using errcode = 'check_violation';
  end if;
  if length(reason) < 3 then
    raise exception 'a reason is required' using errcode = 'check_violation', hint = 'reason_required';
  end if;
  if private.waste_voided(w.id) then
    raise exception 'already cancelled' using errcode = 'check_violation', hint = 'already_voided';
  end if;
  -- تالف التوصيل أو قرار المرتجع جزء من مستند ثاني
  if exists (select 1 from public.receipt_lines rl where rl.damage_waste_id = w.id)
     or exists (select 1 from public.return_dispositions d where d.waste_record_id = w.id) then
    raise exception 'this waste belongs to a receipt or a return' using errcode = 'check_violation', hint = 'linked';
  end if;

  perform pg_advisory_xact_lock(hashtext('mekasa:count:' || w.location_id::text));

  insert into public.audit_log (table_name, row_id, action, old_values, new_values, reason, changed_by)
  values ('waste_records', w.id::text, 'update', to_jsonb(w), jsonb_build_object('voided', true), reason, caller)
  returning id into audit_id;

  for m in
    select sm.* from public.stock_movements sm
    where sm.waste_record_id = w.id and sm.movement_type = 'waste'
  loop
    insert into public.stock_movements (
      occurred_at, location_id, product_id, batch_id, qty_pieces, movement_type, correction_audit_id, created_by
    )
    values (m.occurred_at, m.location_id, m.product_id, m.batch_id, -m.qty_pieces, 'admin_correction', audit_id, caller);
    perform private.carry_to_next_count(m.location_id, m.product_id, m.batch_id, m.occurred_at, m.qty_pieces, audit_id);
  end loop;

  insert into public.waste_voids (waste_record_id, location_id, reason, voided_by, reversal_audit_id)
  values (w.id, w.location_id, reason, caller, audit_id);
end;
$$;

revoke all on function public.void_waste(uuid, text) from public, anon;
grant execute on function public.void_waste(uuid, text) to authenticated;

-- نفس التعريفات السابقة، مع استثناء التالف الملغي
CREATE OR REPLACE FUNCTION public.report_daily(p_from date, p_to date)
 RETURNS TABLE(day date, location_id uuid, consumed_cakes numeric, consumed_loose integer, waste_cakes numeric)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  perform private.report_range_ok(p_from, p_to);
  return query
  with cake as (
    select p.id, p.effective_pieces_per_cake as ppc from public.v_products p where p.kind = 'cake'
  ),
  used as (
    select v.business_date as d, v.location_id as loc,
      sum(case when c.ppc is not null then v.consumed_pieces::numeric / c.ppc else 0 end) as cakes,
      sum(case when c.ppc is null then v.consumed_pieces else 0 end)::int as loose
    from public.v_count_consumption v
    join cake c on c.id = v.product_id
    where v.business_date between p_from and p_to
    group by 1, 2
  ),
  wasted as (
    select (w.occurred_at at time zone 'Asia/Amman')::date as d, w.location_id as loc,
      sum(case when c.ppc is not null then w.qty_pieces::numeric / c.ppc else 0 end) as cakes
    from public.waste_records w
    join cake c on c.id = w.product_id
    where (w.occurred_at at time zone 'Asia/Amman')::date between p_from and p_to
      and not private.waste_voided(w.id)
    group by 1, 2
  )
  select coalesce(u.d, x.d), coalesce(u.loc, x.loc),
    round(coalesce(u.cakes, 0), 1), coalesce(u.loose, 0), round(coalesce(x.cakes, 0), 1)
  from used u
  full join wasted x on x.d = u.d and x.loc = u.loc
  order by 1, 2;
end;
$function$;

CREATE OR REPLACE FUNCTION public.report_products(p_from date, p_to date)
 RETURNS TABLE(product_id uuid, consumed_pieces integer, waste_pieces integer, produced_pieces integer, received_pieces integer)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  since timestamptz := (p_from::timestamp at time zone 'Asia/Amman');
  until timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Amman');
begin
  perform private.report_range_ok(p_from, p_to);
  return query
  select
    p.id,
    coalesce((select sum(v.consumed_pieces) from public.v_count_consumption v
              where v.product_id = p.id and v.business_date between p_from and p_to), 0)::int,
    coalesce((select sum(w.qty_pieces) from public.waste_records w
              where w.product_id = p.id and w.occurred_at >= since and w.occurred_at < until
                and not private.waste_voided(w.id)), 0)::int,
    coalesce((select sum(m.qty_pieces) from public.stock_movements m
              where m.product_id = p.id and m.movement_type = 'production'
                and not private.movement_voided(m.movement_type, m.production_line_id, null)
                and m.occurred_at >= since and m.occurred_at < until), 0)::int,
    coalesce((select sum(m.qty_pieces) from public.stock_movements m
              where m.product_id = p.id and m.movement_type = 'receipt_in'
                and m.occurred_at >= since and m.occurred_at < until), 0)::int
  from public.products p
  where p.kind = 'cake';
end;
$function$;

CREATE OR REPLACE FUNCTION public.report_locations(p_from date, p_to date)
 RETURNS TABLE(location_id uuid, consumed_cakes numeric, consumed_loose integer, waste_cakes numeric, waste_loose integer, received_cakes numeric, received_loose integer, produced_cakes numeric, produced_loose integer, dispatched_cakes numeric, dispatched_loose integer, counts_expected integer, counts_done integer, counts_on_time integer, receipt_lines integer, receipt_diffs integer, impossible_lines integer)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
      and not private.movement_voided(m.movement_type, m.production_line_id, m.dispatch_line_id)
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
      and not private.waste_voided(w.id)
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
$function$;

-- تصفير فترة المعاينة: الإلغاءات كمان (waste_voids مربوط بالتالف)
CREATE OR REPLACE FUNCTION public.it_reset_operations(p_confirm text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_it_admin() then
    raise exception 'only IT can reset the system' using errcode = 'insufficient_privilege';
  end if;
  if not (select a.preview_mode from public.app_settings a) then
    raise exception 'reset is closed after the preview period' using errcode = 'check_violation', hint = 'preview_over';
  end if;
  if p_confirm is distinct from 'صفّر' then
    raise exception 'type the confirmation word' using errcode = 'check_violation', hint = 'confirm';
  end if;

  set local session_replication_role = replica;
  truncate table
    public.stock_movements, public.stock_count_lines, public.stock_counts,
    public.dispatch_line_batches, public.dispatch_lines, public.dispatches,
    public.receipt_lines, public.receipts, public.return_dispositions,
    public.request_mark_outs, public.stock_request_missing, public.stock_request_lines, public.stock_requests,
    public.production_lines, public.production_entries, public.batches,
    public.raw_count_lines, public.raw_counts, public.raw_movements,
    public.waste_voids, public.document_voids,
    public.waste_records, public.task_runs,
    public.alert_log, public.notification_log, public.notifications,
    public.ai_messages, public.ai_conversations, public.ai_usage_log,
    public.login_attempts, public.audit_log;
  set local session_replication_role = origin;

  insert into public.audit_log (table_name, row_id, action, reason, changed_by)
  values ('system', 'reset', 'delete', 'تصفير النظام (فترة المعاينة)', (select auth.uid()));
end;
$function$;
