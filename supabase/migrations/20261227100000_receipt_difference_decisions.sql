-- 27 ديسمبر 2026: الفرق بالاستلام مش دايماً تالف. الأدمن بيقدر يقول:
--   other_branch: فرع ثاني استلمها (الستوك بينضاف/بينقص عند هالفرع)
--   not_sent:     اللي انسجل بالإخراج غلط، واللي طلع فعلاً هو اللي وصل (الستوك بيتصحح بالمصدر)
-- ما في حذف ولا تعديل كميات: حركات admin_correction مع سطر بسجل التعديلات، والقرار بينفك (بحركات معاكسة).
alter type public.discrepancy_resolution add value if not exists 'other_branch';
alter type public.discrepancy_resolution add value if not exists 'not_sent';

alter table public.receipt_lines
  add column resolution_location_id uuid references public.locations (id),
  -- الحركات اللي عملها القرار: [{location, batch, qty, at}]، مشان ينفك
  add column resolution_moves jsonb,
  -- فرق معاكس بفرع ثاني انحل مع هالسطر (بيأشّر على السطر اللي عليه القرار)
  add column resolution_link uuid references public.receipt_lines (id);

create index receipt_lines_resolution_link_idx on public.receipt_lines (resolution_link)
  where resolution_link is not null;

-- سطر عليه قرار غيّر ستوك: ما بتتغير كميته ولا قراره إلا بعد ما ينفك القرار
create or replace function private.protect_receipt_decision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.resolution_moves is not null or old.resolution_link is not null)
     and coalesce(current_setting('mekasa.receipt_decision', true), '') <> 'on'
     and (new.whole_cakes, new.loose_pieces, new.resolution, new.resolution_location_id, new.resolution_moves, new.resolution_link)
         is distinct from
         (old.whole_cakes, old.loose_pieces, old.resolution, old.resolution_location_id, old.resolution_moves, old.resolution_link)
  then
    raise exception 'this difference was already decided' using errcode = 'check_violation', hint = 'difference_decided';
  end if;
  return new;
end;
$$;

create trigger receipt_lines_protect_decision
  before update on public.receipt_lines
  for each row execute function private.protect_receipt_decision();

-- حركة تصحيح + عكسها على أول جرد بعدها (الجرد عدّ الموجود فعلاً، فالستوك الحالي ما بيتغير وبيتصحح الاستهلاك)
create or replace function private.correct_stock_at(
  p_location uuid, p_product uuid, p_batch uuid, p_qty int, p_at timestamptz, p_audit bigint
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_qty = 0 then
    return;
  end if;
  insert into public.stock_movements (
    occurred_at, location_id, product_id, batch_id, qty_pieces, movement_type, correction_audit_id, created_by
  )
  values (p_at, p_location, p_product, p_batch, p_qty, 'admin_correction', p_audit, (select auth.uid()));
  -- التغليف بالفروع ما بينجرد
  if private.kind_allowed_at(p_location, (select p.kind from public.products p where p.id = p_product)) then
    perform private.carry_to_next_count(p_location, p_product, p_batch, p_at, -p_qty, p_audit);
  end if;
end;
$$;

revoke all on function private.protect_receipt_decision() from public, anon, authenticated;
revoke all on function private.correct_stock_at(uuid, uuid, uuid, int, timestamptz, bigint) from public, anon, authenticated;

-- بترجع قديش قطعة انحلت مع فرق معاكس مسجّل عند الفرع الثاني (بدون ما ينحسبوا مرتين)
create or replace function public.admin_decide_receipt_difference(
  p_line_id uuid, p_decision public.discrepancy_resolution, p_branch_id uuid default null, p_note text default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  line public.receipt_lines;
  rec public.receipts;
  dline public.dispatch_lines;
  d public.dispatches;
  other public.locations;
  remaining int;
  matched int := 0;
  take int;
  moves jsonb := '[]'::jsonb;
  matches uuid[] := '{}';
  reason text;
  audit_id bigint;
  m record;
begin
  if not private.is_admin() then
    raise exception 'only an admin can decide a receipt difference' using errcode = 'insufficient_privilege';
  end if;
  if p_decision is null or p_decision::text not in ('other_branch', 'not_sent') then
    raise exception 'use admin_resolve_receipt_line for this decision' using errcode = 'check_violation';
  end if;

  select * into dline from public.dispatch_lines dl
  where dl.id = (select rl.dispatch_line_id from public.receipt_lines rl where rl.id = p_line_id);
  if dline.id is null then
    raise exception 'receipt line not found' using errcode = 'no_data_found';
  end if;
  select * into d from public.dispatches x where x.id = dline.dispatch_id;
  if d.kind = 'return' then
    raise exception 'returns are decided at the factory' using errcode = 'check_violation';
  end if;

  if p_decision::text = 'other_branch' then
    select * into other from public.locations l where l.id = p_branch_id and l.kind = 'branch' and l.is_active;
    if other.id is null or other.id in (d.to_location_id, d.from_location_id) then
      raise exception 'choose another branch' using errcode = 'check_violation', hint = 'choose_branch';
    end if;
    perform pg_advisory_xact_lock(hashtext('mekasa:count:' || other.id::text));
  else
    perform pg_advisory_xact_lock(hashtext('mekasa:count:' || d.from_location_id::text));
  end if;

  -- بعد القفل: قرارين بنفس اللحظة ما بيتحسبوا مرتين
  select * into line from public.receipt_lines rl where rl.id = p_line_id for update;
  select * into rec from public.receipts r where r.id = line.receipt_id;
  if line.resolution_moves is not null or line.resolution_link is not null then
    raise exception 'this difference was already decided' using errcode = 'check_violation', hint = 'difference_decided';
  end if;
  -- موجب: ناقص عند اللي استلم. سالب: وصله زيادة
  remaining := dline.qty_pieces - line.qty_pieces;
  if remaining = 0 then
    raise exception 'there is no difference' using errcode = 'check_violation', hint = 'no_difference';
  end if;

  if p_decision::text = 'other_branch' then
    -- الفرع الثاني ممكن يكون سجّلها أصلاً بالعكس (وصله زيادة): هاي ستوكها محسوب، فبس منسكّر الفرقين مع بعض
    for m in
      select rl.id, dl.qty_pieces - rl.qty_pieces as diff
      from public.receipt_lines rl
      join public.receipts r on r.id = rl.receipt_id
      join public.dispatch_lines dl on dl.id = rl.dispatch_line_id
      where r.location_id = other.id and dl.product_id = dline.product_id
        and rl.resolution is null and rl.resolution_link is null
        and sign(dl.qty_pieces - rl.qty_pieces) = -sign(remaining)
        and r.received_at between rec.received_at - interval '2 days' and rec.received_at + interval '2 days'
      order by abs(extract(epoch from r.received_at - rec.received_at)), rl.id
      for update of rl
    loop
      -- بس فرق بينحل كله: باقي مش مفسّر لازم يضل مفتوح
      continue when abs(m.diff) > abs(remaining);
      matches := matches || m.id;
      matched := matched + abs(m.diff);
      remaining := remaining + m.diff;
      exit when remaining = 0;
    end loop;
    if remaining <> 0 then
      moves := jsonb_build_array(jsonb_build_object(
        'location', other.id, 'batch', null, 'qty', remaining, 'at', rec.received_at));
    end if;
    reason := case when dline.qty_pieces > line.qty_pieces then 'الناقص استلمه ' else 'الزايد كان لـ' end || other.name;
  else
    -- بترجع لآخر دفعة طلعت أول. الصوصات ما إلها ستوك بالمصنع، فما في حركات
    for m in
      select sm.location_id, sm.batch_id, -sm.qty_pieces as qty, sm.occurred_at
      from public.stock_movements sm
      left join public.batches b on b.id = sm.batch_id
      where sm.dispatch_line_id = dline.id and sm.movement_type = 'dispatch_out'
      order by b.production_date desc nulls last, sm.id
    loop
      take := case when remaining > 0 then least(remaining, m.qty) else remaining end;
      moves := moves || jsonb_build_object(
        'location', m.location_id, 'batch', m.batch_id, 'qty', take, 'at', m.occurred_at);
      remaining := remaining - take;
      exit when remaining = 0;
    end loop;
    reason := case when dline.qty_pieces > line.qty_pieces
      then 'الناقص ما طلع أصلاً' else 'طلع أكثر من المسجّل' end;
  end if;

  perform set_config('mekasa.change_reason', left(concat_ws(': ', reason, nullif(trim(p_note), '')), 300), true);
  perform set_config('mekasa.receipt_decision', 'on', true);
  update public.receipt_lines
  set resolution = p_decision, resolved_by = caller, resolved_at = now(),
      resolution_note = nullif(trim(p_note), ''),
      resolution_location_id = other.id, resolution_moves = moves
  where id = line.id;

  select a.id into audit_id from public.audit_log a
  where a.table_name = 'receipt_lines' and a.row_id = line.id::text
  order by a.id desc limit 1;

  update public.receipt_lines
  set resolution = 'other_branch', resolved_by = caller, resolved_at = now(),
      resolution_location_id = rec.location_id, resolution_link = line.id
  where id = any (matches);
  perform set_config('mekasa.receipt_decision', 'off', true);

  for m in
    select * from jsonb_to_recordset(moves) as x(location uuid, batch uuid, qty int, at timestamptz)
  loop
    perform private.correct_stock_at(m.location, dline.product_id, m.batch, m.qty, m.at, audit_id);
  end loop;

  return matched;
end;
$$;

-- فك أي قرار: الفرق بيرجع مفتوح، والستوك بيرجع متل ما كان
create or replace function public.admin_reopen_receipt_difference(p_line_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  line public.receipt_lines;
  item uuid;
  audit_id bigint;
  loc uuid;
  m record;
begin
  if not private.is_admin() then
    raise exception 'only an admin can reopen a receipt difference' using errcode = 'insufficient_privilege';
  end if;
  -- السطر المربوط بيتفك مع السطر اللي عليه القرار
  select * into line from public.receipt_lines rl
  where rl.id = (select coalesce(x.resolution_link, x.id) from public.receipt_lines x where x.id = p_line_id);
  if line.id is null then
    raise exception 'receipt line not found' using errcode = 'no_data_found';
  end if;
  for loc in
    select distinct (x ->> 'location')::uuid from jsonb_array_elements(coalesce(line.resolution_moves, '[]'::jsonb)) x order by 1
  loop
    perform pg_advisory_xact_lock(hashtext('mekasa:count:' || loc::text));
  end loop;
  select * into line from public.receipt_lines rl where rl.id = line.id for update;
  if line.resolution is null then
    return;
  end if;
  select dl.product_id into item from public.dispatch_lines dl where dl.id = line.dispatch_line_id;

  perform set_config('mekasa.change_reason', 'رجّع القرار على فرق الاستلام', true);
  perform set_config('mekasa.receipt_decision', 'on', true);
  update public.receipt_lines
  set resolution = null, resolved_by = null, resolved_at = null, resolution_note = null,
      resolution_location_id = null, resolution_moves = null
  where id = line.id;
  select a.id into audit_id from public.audit_log a
  where a.table_name = 'receipt_lines' and a.row_id = line.id::text
  order by a.id desc limit 1;
  update public.receipt_lines
  set resolution = null, resolved_by = null, resolved_at = null, resolution_note = null,
      resolution_location_id = null, resolution_link = null
  where resolution_link = line.id;
  perform set_config('mekasa.receipt_decision', 'off', true);

  for m in
    select * from jsonb_to_recordset(coalesce(line.resolution_moves, '[]'::jsonb))
      as x(location uuid, batch uuid, qty int, at timestamptz)
  loop
    perform private.correct_stock_at(m.location, item, m.batch, -m.qty, m.at, audit_id);
  end loop;
end;
$$;
