-- 30 نوفمبر: الحد الأدنى حسب اليوم للمصنع كمان (حد الويكند الخميس–السبت والأيام العادية).
-- v_below_min بياخذ حد يوم الجرد لكل المواقع، فبس الـ trigger كان مانعه.
create or replace function private.daily_min_branch_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.locations l where l.id = new.location_id and l.kind in ('branch', 'factory')
  ) then
    raise exception 'daily minimums are for branches and the factory only' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
