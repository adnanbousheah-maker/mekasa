-- المرحلتين 9.2 و9.3 (خطة 13 ديسمبر): صفحة "صحة النظام" (IT والأدمن)، ونبضة الكرون.
--
-- cron_heartbeats: كل مرة /api/cron/reminders بيخلص صح بيكتب وقته هون (service role). إذا النبضة
-- أقدم من 10 دقايق يعني التذكيرات واقفة (pg_cron، أو Vault، أو التطبيق ما بيرد)، فبتطلع بـ"لازم تتصرف"
-- للإدارة وبصفحة الصحة، ولما ترجع بينبعت إشعار لـ IT قديش وقفت.
create table public.cron_heartbeats (
  name text primary key check (name in ('reminders')),
  last_ok_at timestamptz not null,
  -- الفرق عن النبضة اللي قبلها (ثواني)
  last_gap_seconds int
);

alter table public.cron_heartbeats enable row level security;

create policy cron_heartbeats_read on public.cron_heartbeats
  for select to authenticated
  using ((select private.can_read_all()));

revoke insert, update, delete, truncate on public.cron_heartbeats from public, anon, authenticated;
grant select on public.cron_heartbeats to authenticated;

-- كل اللي بتحتاجه صفحة الصحة بطلب واحد. الأدمن (وIT أدمن كمان): الأدمن بيوصلها من تنبيه "التذكيرات واقفة".
create function public.it_health()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not private.is_admin() then
    raise exception 'only an admin can read system health' using errcode = 'insufficient_privilege';
  end if;

  select jsonb_build_object(
    'checked_at', now(),
    'db_bytes', pg_database_size(current_database()),
    'tables', (
      select coalesce(jsonb_agg(t order by t.bytes desc), '[]'::jsonb)
      from (
        select c.relname as name, pg_total_relation_size(c.oid) as bytes
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
        order by pg_total_relation_size(c.oid) desc
        limit 8
      ) t
    ),
    'storage', (
      select coalesce(jsonb_agg(s order by s.bytes desc), '[]'::jsonb)
      from (
        select o.bucket_id as bucket, count(*) as files,
               coalesce(sum((o.metadata ->> 'size')::bigint), 0) as bytes
        from storage.objects o
        group by o.bucket_id
      ) s
    ),
    'heartbeat', (
      select jsonb_build_object('last_ok_at', h.last_ok_at, 'last_gap_seconds', h.last_gap_seconds)
      from public.cron_heartbeats h where h.name = 'reminders'
    ),
    'jobs', (
      select coalesce(jsonb_agg(j order by j.name), '[]'::jsonb)
      from (
        select jb.jobname as name, jb.schedule, jb.active,
               last.start_time as last_run_at, last.status as last_status,
               left(last.return_message, 200) as last_message,
               (select count(*) from cron.job_run_details d
                where d.jobid = jb.jobid and d.status = 'failed'
                  and d.start_time > now() - interval '24 hours') as failed_24h
        from cron.job jb
        left join lateral (
          select d.start_time, d.status, d.return_message
          from cron.job_run_details d
          where d.jobid = jb.jobid
          order by d.start_time desc
          limit 1
        ) last on true
      ) j
    ),
    'http_last_hour', (
      select jsonb_build_object(
        'ok', count(*) filter (where r.status_code between 200 and 299),
        'failed', count(*) filter (where r.status_code is null or r.status_code not between 200 and 299),
        'last_error', (
          select coalesce(r2.error_msg, r2.status_code::text)
          from net._http_response r2
          where r2.created > now() - interval '1 hour'
            and (r2.status_code is null or r2.status_code not between 200 and 299)
          order by r2.created desc
          limit 1
        )
      )
      from net._http_response r
      where r.created > now() - interval '1 hour'
    ),
    'logins_24h', (
      select jsonb_build_object(
        'ok', count(*) filter (where la.succeeded),
        'failed', count(*) filter (where not la.succeeded)
      )
      from public.login_attempts la
      where la.attempted_at > now() - interval '24 hours'
    )
  ) into result;

  return result;
end;
$$;

revoke execute on function public.it_health() from public, anon;
grant execute on function public.it_health() to authenticated;
