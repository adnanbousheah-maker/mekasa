-- سرعة التقارير (19 ديسمبر): private.movement_voided كانت تشتغل بصلاحيات الموظف،
-- فـ RLS على dispatch_lines/dispatches/production_lines بينحسب لكل حركة بالفترة.
-- report_locations لأسبوع كانت تاخذ 4 ثواني وللشهر 10 (أكثر من حد الـ 8)، وتقرير المصنع
-- كان يطلع "statement timeout". الدالة بترجع بس هل الحركة ملغية (نعم/لا)، فبتشتغل
-- كـ definer وبتصير بأجزاء من الثانية. نفس الشي لـ private.waste_voided.

create or replace function private.movement_voided(p_type public.movement_type, p_production_line uuid, p_dispatch_line uuid)
returns boolean
language sql
stable
security definer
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

create or replace function private.waste_voided(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.waste_voids v where v.waste_record_id = p_id);
$$;

revoke all on function private.movement_voided(public.movement_type, uuid, uuid) from public, anon;
grant execute on function private.movement_voided(public.movement_type, uuid, uuid) to authenticated;
revoke all on function private.waste_voided(uuid) from public, anon;
grant execute on function private.waste_voided(uuid) to authenticated;
