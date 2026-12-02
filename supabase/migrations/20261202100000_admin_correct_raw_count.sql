-- 2 ديسمبر: الأدمن بيصحّح سطر بجرد مواد أولية مؤكد (مثلاً "4 كراتين" والصح "4 علب")، بسبب إجباري.
-- نفس فكرة admin_correct_count_line: السطر بيتعدّل (وبيتسجل بسجل التعديلات باسم الأدمن)،
-- وحركة بالفرق على الجرد المصحح، والعكس على أول جرد مواد بعده بنفس الموقع، فالستوك الحالي
-- بيضل متل آخر جرد والاستهلاك بالفترتين بيضل صح.
create function public.admin_correct_raw_count_line(
  p_line_id uuid,
  p_unit_id uuid,
  p_qty numeric,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  old_line public.raw_count_lines;
  cnt public.raw_counts;
  factor numeric := 1;
  new_base numeric;
  delta numeric;
  audit_id bigint;
  first_type public.raw_movement_type;
  next_line uuid;
  next_started timestamptz;
begin
  if not private.is_admin() then
    raise exception 'only an admin can correct a confirmed count' using errcode = 'insufficient_privilege';
  end if;
  if p_qty is null or p_qty < 0 or p_qty > 100000 then
    raise exception 'the quantity is not valid' using errcode = 'check_violation';
  end if;

  select * into old_line from public.raw_count_lines l where l.id = p_line_id for update;
  if not found then
    raise exception 'count line not found' using errcode = 'no_data_found';
  end if;
  select * into cnt from public.raw_counts c where c.id = old_line.count_id;
  if cnt.status <> 'confirmed' then
    raise exception 'only confirmed counts are corrected' using errcode = 'check_violation';
  end if;

  if p_unit_id is not null then
    select u.factor_to_base into factor
    from public.raw_material_units u
    where u.id = p_unit_id and u.material_id = old_line.material_id;
    if not found then
      raise exception 'the unit is not for this material' using errcode = 'check_violation';
    end if;
  end if;
  new_base := round(p_qty * factor, 3);

  perform pg_advisory_xact_lock(hashtext('mekasa:raw:' || cnt.location_id::text));
  perform set_config('mekasa.change_reason', coalesce(p_reason, ''), true);
  perform private.require_change_reason();

  update public.raw_count_lines
  set entered_unit_id = p_unit_id, entered_qty = p_qty, qty_base = new_base, entered_parts = null
  where id = p_line_id;

  delta := new_base - old_line.qty_base;
  if delta = 0 then
    return;
  end if;

  select a.id into audit_id
  from public.audit_log a
  where a.table_name = 'raw_count_lines' and a.row_id = p_line_id::text
  order by a.id desc
  limit 1;

  -- نفس نوع حركة السطر الأصلية (أول جرد = رصيد افتتاحي)
  select m.movement_type into first_type
  from public.raw_movements m
  where m.raw_count_line_id = p_line_id and m.correction_audit_id is null
  order by m.id
  limit 1;

  insert into public.raw_movements (
    occurred_at, location_id, material_id, qty_base, movement_type, raw_count_line_id, correction_audit_id, created_by
  )
  values (
    cnt.started_at, cnt.location_id, old_line.material_id, delta, coalesce(first_type, 'count_adjustment'),
    p_line_id, audit_id, caller
  );

  select l.id, c.started_at into next_line, next_started
  from public.raw_count_lines l
  join public.raw_counts c on c.id = l.count_id
  where c.location_id = cnt.location_id
    and c.status = 'confirmed'
    and c.started_at > cnt.started_at
    and l.material_id = old_line.material_id
  order by c.started_at
  limit 1;

  -- العكس على أول جرد بعده فيه هالمادة. جرد المواد ممكن يكون جزئي (Excel)، فإذا ما في جرد بعده
  -- فيه هالمادة، الستوك الحالي لسا ماشي من هالجرد والتصحيح لازم يغيّره.
  if next_line is not null then
    insert into public.raw_movements (
      occurred_at, location_id, material_id, qty_base, movement_type, raw_count_line_id, correction_audit_id, created_by
    )
    values (
      next_started, cnt.location_id, old_line.material_id, -delta, 'count_adjustment', next_line, audit_id, caller
    );
  end if;
end;
$$;

revoke execute on function public.admin_correct_raw_count_line(uuid, uuid, numeric, text) from public, anon;
grant execute on function public.admin_correct_raw_count_line(uuid, uuid, numeric, text) to authenticated;
