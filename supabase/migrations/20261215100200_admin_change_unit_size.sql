-- المرحلة 9.1 (خطة 13 ديسمبر): تغيير حجم تعبئة مادة أولية مع إعادة حساب الجرودات.
-- قبل كانت تنعمل يدوي بالـ SQL (المربى، الأوريو، العسل...): الحجم كان غلط، فكل جرد انكتب بهالتعبئة
-- لازم ينحسب من جديد بنفس عدد التعبئات اللي انعدّت.
--
-- لكل جرد مؤكد فيه هالمادة (بالترتيب، لكل موقع): الكمية الجديدة = نفس اللي انكتب بالحجم الجديد،
-- والفرق delta. الستوك وقت الجرد لازم يتغير بـ delta بالضبط، فحركة كل جرد = delta − delta الجرد
-- اللي قبله (جرد بوحدة ثانية delta تبعه صفر، فحركته بترجّع الفرق). بعد آخر جرد الستوك = العد الجديد.
-- الاستلامات القديمة ما بتتغير (اللي انكتب وقتها انستلم فعلاً بكميته الأساسية).
-- الحد الأدنى بيضل بنفس عدد التعبئات إذا p_scale_min.
create function public.admin_change_unit_size(
  p_unit_id uuid,
  p_factor numeric,
  p_reason text,
  p_scale_min boolean default true
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  unit public.raw_material_units;
  audit_id bigint;
  r record;
  last_location uuid;
  prev_delta numeric := 0;
  new_base numeric;
  delta numeric;
  step numeric;
  line_type public.raw_movement_type;
  changed int := 0;
begin
  if not private.is_admin() then
    raise exception 'only an admin can change a unit size' using errcode = 'insufficient_privilege';
  end if;
  if p_factor is null or p_factor <= 0 or p_factor > 100000 then
    raise exception 'the size is not valid' using errcode = 'check_violation';
  end if;

  select * into unit from public.raw_material_units u where u.id = p_unit_id for update;
  if not found then
    raise exception 'unit not found' using errcode = 'no_data_found';
  end if;
  if unit.factor_to_base = p_factor then
    return 0;
  end if;

  perform set_config('mekasa.change_reason', coalesce(p_reason, ''), true);
  perform private.require_change_reason();

  if p_scale_min then
    update public.raw_materials m
    set min_qty = round(m.min_qty * p_factor / unit.factor_to_base, 3)
    where m.id = unit.material_id and m.min_qty > 0;
  end if;

  update public.raw_material_units set factor_to_base = p_factor where id = p_unit_id;

  select a.id into audit_id
  from public.audit_log a
  where a.table_name = 'raw_material_units' and a.row_id = p_unit_id::text
  order by a.id desc
  limit 1;

  for r in
    select l.id, l.qty_base, l.entered_unit_id, l.entered_qty, l.entered_parts, c.location_id, c.started_at
    from public.raw_count_lines l
    join public.raw_counts c on c.id = l.count_id
    where l.material_id = unit.material_id and c.status = 'confirmed'
    order by c.location_id, c.started_at, c.id
  loop
    if r.location_id is distinct from last_location then
      perform pg_advisory_xact_lock(hashtext('mekasa:raw:' || r.location_id::text));
      last_location := r.location_id;
      prev_delta := 0;
    end if;

    if r.entered_parts is not null then
      select round(sum((p ->> 'qty')::numeric * case
               when p ->> 'unit_id' is null then 1
               when (p ->> 'unit_id')::uuid = p_unit_id then p_factor
               else coalesce((select u.factor_to_base from public.raw_material_units u
                              where u.id = (p ->> 'unit_id')::uuid), 1)
             end), 3)
        into new_base
      from jsonb_array_elements(r.entered_parts) p;
    elsif r.entered_unit_id = p_unit_id then
      new_base := round(r.entered_qty * p_factor, 3);
    else
      new_base := r.qty_base;
    end if;

    delta := new_base - r.qty_base;
    if delta <> 0 then
      update public.raw_count_lines set qty_base = new_base where id = r.id;
      changed := changed + 1;
    end if;

    step := delta - prev_delta;
    if step <> 0 then
      select m.movement_type into line_type
      from public.raw_movements m
      where m.raw_count_line_id = r.id and m.correction_audit_id is null
      order by m.id
      limit 1;

      insert into public.raw_movements (
        occurred_at, location_id, material_id, qty_base, movement_type, raw_count_line_id, correction_audit_id, created_by
      )
      values (
        r.started_at, r.location_id, unit.material_id, step, coalesce(line_type, 'count_adjustment'),
        r.id, audit_id, caller
      );
    end if;
    prev_delta := delta;
  end loop;

  return changed;
end;
$$;

revoke execute on function public.admin_change_unit_size(uuid, numeric, text, boolean) from public, anon;
grant execute on function public.admin_change_unit_size(uuid, numeric, text, boolean) to authenticated;
