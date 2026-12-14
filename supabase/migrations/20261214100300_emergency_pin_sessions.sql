-- 14 ديسمبر 2026 (خطة المراجعة 3.4): رمز الطوارئ من السيرفر (/api/cron/emergency-pin) بيطلّع الموظف
-- من كل أجهزته، متل الرمز الجديد من لوحة الإدارة (admin_record_pin_reset). للسيرفر (service role) بس.

create or replace function public.service_end_staff_sessions(p_staff_id uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (delete from auth.sessions where user_id = p_staff_id returning 1)
  select count(*)::int from gone;
$$;

revoke execute on function public.service_end_staff_sessions(uuid) from public, anon, authenticated;
grant execute on function public.service_end_staff_sessions(uuid) to service_role;
