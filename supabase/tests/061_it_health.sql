-- 15 ديسمبر 2026 (المرحلتين 9.2 و9.3): صفحة صحة النظام لـ IT، ونبضة الكرون.
begin;
select no_plan();

select tests.create_staff('9e9e9e9e-0000-4000-8000-000000000061', 'IT', '962791180061', null, '{admin,it_admin}');
select tests.create_staff('9e9e9e9e-0000-4000-8000-000000000062', 'أدمن', '962791180062', null, '{admin}');
select tests.create_staff('9e9e9e9e-0000-4000-8000-000000000063', 'موظف', '962791180063', 'JBH', '{branch_staff}');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.cron_heartbeats'::regclass),
  'cron_heartbeats has RLS'
);

select tests.as_postgres();
insert into public.cron_heartbeats (name, last_ok_at, last_gap_seconds) values ('reminders', now(), 60);

select tests.authenticate_as('9e9e9e9e-0000-4000-8000-000000000062');
select ok((public.it_health() ->> 'db_bytes')::bigint > 0, 'an admin reads system health too');
select is((select count(*)::int from public.cron_heartbeats), 1, 'the admin sees the heartbeat');
select throws_ok(
  $$ update public.cron_heartbeats set last_ok_at = now() $$,
  '42501', null, 'nobody writes the heartbeat from the app'
);

select tests.authenticate_as('9e9e9e9e-0000-4000-8000-000000000063');
select is((select count(*)::int from public.cron_heartbeats), 0, 'branch staff do not see the heartbeat');
select throws_ok($$ select public.it_health() $$, '42501', null, 'branch staff cannot read system health');

select tests.authenticate_as('9e9e9e9e-0000-4000-8000-000000000061');
select ok((public.it_health() ->> 'db_bytes')::bigint > 0, 'IT reads the database size');
select ok(jsonb_typeof(public.it_health() -> 'jobs') = 'array', 'IT reads the cron jobs');
select is((public.it_health() -> 'heartbeat' ->> 'last_gap_seconds')::int, 60, 'IT reads the heartbeat');

select * from finish();
rollback;
