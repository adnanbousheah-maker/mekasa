-- أزرار بدل التصليح اليدوي بالـ SQL (المرحلة 9 بخطة التقييم):
-- إلغاء تسجيل إنتاج، إلغاء إخراج ما انستلم، وإلغاء جرد (مثلاً جرد انعمل مرتين).
-- ما في حذف: المستند بيضل، وبينضاف صف بـ document_voids وحركات معاكسة.
-- الحركة المعاكسة وقت المستند الأصلي، والعكس على أول جرد مؤكد بعده بالموقع
-- (متل admin_correct_count_line)، فالستوك بعد آخر جرد بيضل متل ما انعدّ.

create table public.document_voids (
  kind text not null check (kind in ('production', 'dispatch', 'count')),
  document_id uuid not null,
  location_id uuid not null references public.locations (id),
  reason text not null check (length(trim(reason)) between 3 and 300),
  voided_by uuid not null references public.staff (id),
  voided_at timestamptz not null default now(),
  reversal_audit_id bigint,
  primary key (kind, document_id)
);

alter table public.document_voids enable row level security;

create policy "staff read voids of their locations" on public.document_voids
  for select to authenticated
  using (location_id = any ((select private.visible_location_ids())::uuid[]));

create trigger document_voids_append_only
  before update or delete on public.document_voids
  for each row execute function private.forbid_modification();

revoke insert, update, delete on public.document_voids from anon, authenticated;

create or replace function private.is_voided(p_kind text, p_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.document_voids v where v.kind = p_kind and v.document_id = p_id);
$$;

-- الجرد الملغي ما بيتعدّل ولا بينضافله أسطر
create or replace function private.guard_voided_count_line()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_voided('count', new.count_id) then
    raise exception 'this count was voided' using errcode = 'check_violation', hint = 'voided';
  end if;
  return new;
end;
$$;

create trigger stock_count_lines_a_not_voided
  before insert or update on public.stock_count_lines
  for each row execute function private.guard_voided_count_line();

-- بيحط الكمية على أول جرد مؤكد (مش ملغي) بالموقع بلّش بعد p_after، على سطر الصنف والدفعة
-- إذا موجود، وإلا admin_correction وقت الجرد. إذا ما في جرد بعده ما بيعمل شي.
create or replace function private.carry_to_next_count(
  p_location uuid, p_product uuid, p_batch uuid, p_after timestamptz, p_qty int, p_audit bigint
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  count_scope text := case when (select p.kind from public.products p where p.id = p_product) = 'sauce'
                           then 'sauce' else 'stock' end;
  later_count public.stock_counts;
  next_line uuid;
begin
  if p_qty = 0 then
    return;
  end if;

  select * into later_count
  from public.stock_counts c
  where c.location_id = p_location and c.status = 'confirmed' and c.scope = count_scope
    and c.started_at > p_after and not c.is_opening
    and not private.is_voided('count', c.id)
  order by c.started_at
  limit 1;

  if later_count.id is null then
    return;
  end if;

  select l.id into next_line
  from public.stock_count_lines l
  where l.count_id = later_count.id and l.product_id = p_product and l.batch_id is not distinct from p_batch;

  if next_line is not null then
    insert into public.stock_movements (
      occurred_at, location_id, product_id, batch_id, qty_pieces, movement_type, count_line_id, correction_audit_id, created_by
    )
    values (later_count.started_at, p_location, p_product, p_batch, p_qty, 'count_adjustment', next_line, p_audit,
            (select auth.uid()));
  else
    insert into public.stock_movements (
      occurred_at, location_id, product_id, batch_id, qty_pieces, movement_type, correction_audit_id, created_by
    )
    values (later_count.started_at, p_location, p_product, p_batch, p_qty, 'admin_correction', p_audit,
            (select auth.uid()));
  end if;
end;
$$;

revoke all on function private.is_voided(text, uuid) from public, anon;
revoke all on function private.carry_to_next_count(uuid, uuid, uuid, timestamptz, int, bigint) from public, anon, authenticated;

-- ===================== إلغاء تسجيل إنتاج =====================
create or replace function public.void_production(p_entry_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  entry public.production_entries;
  reason text;
  audit_id bigint;
  m record;
begin
  select * into entry from public.production_entries e where e.id = p_entry_id for update;
  if entry.id is null then
    raise exception 'unknown production record' using errcode = 'check_violation';
  end if;

  if private.is_admin() then
    reason := trim(coalesce(p_reason, ''));
  elsif private.has_role('storekeeper') and entry.recorded_by = caller
        and private.can_count_at(entry.location_id)
        and now() - entry.recorded_at <= interval '15 minutes' then
    reason := 'ألغى تسجيله خلال ربع ساعة';
  else
    raise exception 'you cannot cancel this production record' using errcode = 'insufficient_privilege', hint = 'not_allowed';
  end if;
  if length(reason) < 3 then
    raise exception 'a reason is required' using errcode = 'check_violation', hint = 'reason_required';
  end if;
  if private.is_voided('production', entry.id) then
    raise exception 'already cancelled' using errcode = 'check_violation', hint = 'already_voided';
  end if;

  perform pg_advisory_xact_lock(hashtext('mekasa:count:' || entry.location_id::text));

  insert into public.audit_log (table_name, row_id, action, old_values, new_values, reason, changed_by)
  values (
    'production_entries', entry.id::text, 'update',
    to_jsonb(entry) || jsonb_build_object('lines', (
      select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from public.production_lines l where l.entry_id = entry.id
    )),
    jsonb_build_object('voided', true),
    reason, caller
  )
  returning id into audit_id;

  for m in
    select sm.* from public.stock_movements sm
    join public.production_lines l on l.id = sm.production_line_id
    where l.entry_id = entry.id and sm.movement_type = 'production'
  loop
    insert into public.stock_movements (
      occurred_at, location_id, product_id, batch_id, qty_pieces, movement_type, correction_audit_id, created_by
    )
    values (m.occurred_at, m.location_id, m.product_id, m.batch_id, -m.qty_pieces, 'admin_correction', audit_id, caller);
    perform private.carry_to_next_count(m.location_id, m.product_id, m.batch_id, m.occurred_at, m.qty_pieces, audit_id);
  end loop;

  insert into public.document_voids (kind, document_id, location_id, reason, voided_by, reversal_audit_id)
  values ('production', entry.id, entry.location_id, reason, caller, audit_id);
end;
$$;

-- ===================== إلغاء إخراج ما انستلم =====================
-- الطلب بيرجع "مرسل" (أو "طلع جزء" إذا في إخراج ثاني إله)
create or replace function private.guard_request_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.requesting_location_id, new.supplying_location_id, new.requested_by, new.requested_at, new.note, new.letters)
     is distinct from
     (old.requesting_location_id, old.supplying_location_id, old.requested_by, old.requested_at, old.note, old.letters)
  then
    raise exception 'only the status and approval of a request can change' using errcode = 'restrict_violation';
  end if;

  if old.approved_at is not null
     and (new.approved_by, new.approved_at) is distinct from (old.approved_by, old.approved_at) then
    raise exception 'an approval cannot be changed' using errcode = 'restrict_violation';
  end if;

  if new.status is distinct from old.status and not (
       (old.status = 'pending_approval' and new.status in ('sent', 'cancelled'))
    or (old.status = 'sent' and new.status in ('dispatched', 'partial', 'cancelled'))
    or (old.status = 'partial' and new.status in ('dispatched', 'received'))
    or (old.status = 'dispatched' and new.status = 'received')
    or (coalesce(current_setting('mekasa.dispatch_cancel', true), '') = 'on'
        and old.status in ('partial', 'dispatched', 'received') and new.status in ('sent', 'partial', 'dispatched', 'received'))
  ) then
    raise exception 'a request cannot go from % to %', old.status, new.status using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create or replace function public.cancel_dispatch(p_dispatch_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  d public.dispatches;
  source_kind public.location_kind;
  reason text := trim(coalesce(p_reason, ''));
  audit_id bigint;
  m record;
begin
  select * into d from public.dispatches x where x.id = p_dispatch_id for update;
  if d.id is null then
    raise exception 'unknown dispatch' using errcode = 'check_violation';
  end if;
  select l.kind into source_kind from public.locations l where l.id = d.from_location_id;

  if not (
    private.is_admin()
    or (source_kind = 'factory' and exists (
          select 1 from public.staff_roles r join public.staff s on s.id = r.staff_id
          where r.staff_id = caller and s.is_active and r.role = 'factory_manager'
            and s.location_id = d.from_location_id))
  ) then
    raise exception 'you cannot cancel this dispatch' using errcode = 'insufficient_privilege', hint = 'not_allowed';
  end if;
  if length(reason) < 3 then
    raise exception 'a reason is required' using errcode = 'check_violation', hint = 'reason_required';
  end if;
  if d.status <> 'in_transit' then
    raise exception 'only a dispatch that was not received can be cancelled'
      using errcode = 'check_violation', hint = 'not_in_transit';
  end if;

  perform pg_advisory_xact_lock(hashtext('mekasa:count:' || d.from_location_id::text));
  perform set_config('mekasa.change_reason', reason, true);

  update public.dispatches set status = 'cancelled' where id = d.id;
  select a.id into audit_id from public.audit_log a
  where a.table_name = 'dispatches' and a.row_id = d.id::text
  order by a.id desc limit 1;

  for m in
    select sm.* from public.stock_movements sm
    join public.dispatch_lines l on l.id = sm.dispatch_line_id
    where l.dispatch_id = d.id and sm.movement_type = 'dispatch_out'
  loop
    insert into public.stock_movements (
      occurred_at, location_id, product_id, batch_id, qty_pieces, movement_type, correction_audit_id, created_by
    )
    values (m.occurred_at, m.location_id, m.product_id, m.batch_id, -m.qty_pieces, 'admin_correction', audit_id, caller);
    perform private.carry_to_next_count(m.location_id, m.product_id, m.batch_id, m.occurred_at, m.qty_pieces, audit_id);
  end loop;

  if d.request_id is not null then
    perform set_config('mekasa.dispatch_cancel', 'on', true);
    if exists (select 1 from public.dispatches x where x.request_id = d.request_id and x.status <> 'cancelled') then
      perform private.settle_request(d.request_id, false);
    else
      update public.stock_requests r set status = 'sent'
      where r.id = d.request_id and r.status <> 'sent' and r.status <> 'cancelled';
    end if;
    perform set_config('mekasa.dispatch_cancel', 'off', true);
  end if;

  insert into public.document_voids (kind, document_id, location_id, reason, voided_by, reversal_audit_id)
  values ('dispatch', d.id, d.from_location_id, reason, caller, audit_id);
end;
$$;

-- ===================== إلغاء جرد =====================
-- تعديلات الجرد بتنعكس (السطر بيرجع صفر)، والفرق بيروح على أول جرد بعده.
-- إذا ما في جرد بعده، الستوك بيرجع متل ما كان قبل الجرد.
create or replace function public.void_count(p_count_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  cnt public.stock_counts;
  reason text := trim(coalesce(p_reason, ''));
  audit_id bigint;
  l record;
begin
  if not private.is_admin() then
    raise exception 'only an admin can cancel a count' using errcode = 'insufficient_privilege', hint = 'not_allowed';
  end if;
  if length(reason) < 3 then
    raise exception 'a reason is required' using errcode = 'check_violation', hint = 'reason_required';
  end if;
  select * into cnt from public.stock_counts c where c.id = p_count_id;
  if cnt.id is null or cnt.status <> 'confirmed' then
    raise exception 'unknown count' using errcode = 'check_violation';
  end if;
  if cnt.is_opening then
    raise exception 'the opening count cannot be cancelled' using errcode = 'check_violation', hint = 'opening';
  end if;

  perform pg_advisory_xact_lock(hashtext('mekasa:count:' || cnt.location_id::text));
  if private.is_voided('count', cnt.id) then
    raise exception 'already cancelled' using errcode = 'check_violation', hint = 'already_voided';
  end if;

  insert into public.audit_log (table_name, row_id, action, old_values, new_values, reason, changed_by)
  values ('stock_counts', cnt.id::text, 'update', to_jsonb(cnt), jsonb_build_object('voided', true), reason, caller)
  returning id into audit_id;

  for l in
    select sl.id, sl.product_id, sl.batch_id,
           coalesce(sum(m.qty_pieces), 0)::int as net
    from public.stock_count_lines sl
    join public.stock_movements m on m.count_line_id = sl.id and m.movement_type = 'count_adjustment'
    where sl.count_id = cnt.id
    group by sl.id, sl.product_id, sl.batch_id
  loop
    continue when l.net = 0;
    insert into public.stock_movements (
      occurred_at, location_id, product_id, batch_id, qty_pieces, movement_type, count_line_id, correction_audit_id, created_by
    )
    values (cnt.started_at, cnt.location_id, l.product_id, l.batch_id, -l.net, 'count_adjustment', l.id, audit_id, caller);
    perform private.carry_to_next_count(cnt.location_id, l.product_id, l.batch_id, cnt.started_at, l.net, audit_id);
  end loop;

  -- admin_correction على هالجرد (من تصحيح جرد قبله) بتضل: هي مش من الجرد نفسه

  insert into public.document_voids (kind, document_id, location_id, reason, voided_by, reversal_audit_id)
  values ('count', cnt.id, cnt.location_id, reason, caller, audit_id);
end;
$$;

revoke all on function public.void_production(uuid, text) from public, anon;
revoke all on function public.cancel_dispatch(uuid, text) from public, anon;
revoke all on function public.void_count(uuid, text) from public, anon;
grant execute on function public.void_production(uuid, text) to authenticated;
grant execute on function public.cancel_dispatch(uuid, text) to authenticated;
grant execute on function public.void_count(uuid, text) to authenticated;

-- ===================== التقارير =====================
-- الإنتاج الملغي والإخراج الملغي ما بيدخلوا (والحركة المعاكسة admin_correction أصلاً ما بتدخل)
create or replace function private.movement_voided(p_type public.movement_type, p_production_line uuid, p_dispatch_line uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when p_type = 'production' then exists (
      select 1 from public.production_lines l
      join public.document_voids v on v.kind = 'production' and v.document_id = l.entry_id
      where l.id = p_production_line)
    when p_type = 'dispatch_out' then exists (
      select 1 from public.dispatch_lines l
      join public.dispatches d on d.id = l.dispatch_id
      where l.id = p_dispatch_line and d.status = 'cancelled')
    else false
  end;
$$;
revoke all on function private.movement_voided(public.movement_type, uuid, uuid) from public, anon;
grant execute on function private.movement_voided(public.movement_type, uuid, uuid) to authenticated;
grant execute on function private.is_voided(text, uuid) to authenticated;

-- نفس التعريف السابق، مع استثناء الإنتاج والإخراج الملغيين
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
$function$
;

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
              where w.product_id = p.id and w.occurred_at >= since and w.occurred_at < until), 0)::int,
    coalesce((select sum(m.qty_pieces) from public.stock_movements m
              where m.product_id = p.id and m.movement_type = 'production'
                and m.occurred_at >= since and m.occurred_at < until), 0)::int,
    coalesce((select sum(m.qty_pieces) from public.stock_movements m
              where m.product_id = p.id and m.movement_type = 'receipt_in'
                and m.occurred_at >= since and m.occurred_at < until), 0)::int
  from public.products p
  where p.kind = 'cake';
end;
$function$
;

-- الجرد الملغي (عمود جديد بالآخر)
create or replace view public.v_count_list with (security_invoker = true) as
 SELECT c.id,
    c.location_id,
    c.business_date,
    c.started_at,
    c.confirmed_at,
    c.method,
    c.is_opening,
    c.counted_by,
    c.photo_path,
    s.time_of_day AS schedule_time,
    count(l.id)::integer AS line_count,
    COALESCE(sum(- adj.qty) FILTER (WHERE NOT c.is_opening), 0::bigint)::integer AS consumed_pieces,
    round(COALESCE(sum((- adj.qty::numeric) / l.pieces_per_cake_snapshot::numeric) FILTER (WHERE NOT c.is_opening AND l.pieces_per_cake_snapshot IS NOT NULL), 0::numeric), 1) AS consumed_cakes,
    COALESCE(sum(- adj.qty) FILTER (WHERE NOT c.is_opening AND l.pieces_per_cake_snapshot IS NULL), 0::bigint)::integer AS consumed_loose_only,
    count(*) FILTER (WHERE NOT c.is_opening AND adj.qty > 0)::integer AS impossible_lines,
    count(*) FILTER (WHERE l.ocr_loose_pieces IS NOT NULL AND l.ocr_loose_pieces <> l.loose_pieces OR l.ocr_whole_cakes IS NOT NULL AND l.ocr_whole_cakes <> l.whole_cakes)::integer AS staff_corrected_lines,
    c.scope,
    private.is_voided('count'::text, c.id) AS is_voided
   FROM stock_counts c
     LEFT JOIN count_schedules s ON s.id = c.schedule_id
     LEFT JOIN stock_count_lines l ON l.count_id = c.id
     LEFT JOIN LATERAL ( SELECT COALESCE(sum(m.qty_pieces), 0::bigint)::integer AS qty
           FROM stock_movements m
          WHERE m.count_line_id = l.id AND (m.movement_type = ANY (ARRAY['count_adjustment'::movement_type, 'opening_balance'::movement_type]))) adj ON true
  WHERE c.status = 'confirmed'::count_status
  GROUP BY c.id, s.time_of_day;
;
