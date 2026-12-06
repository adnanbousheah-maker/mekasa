-- 6 ديسمبر 2026: الأدمن بيعتمد فرق الجرد.
begin;
select no_plan();

select tests.create_staff('cfcfcfcf-0000-4000-8000-000000000001', 'أدمن الاعتماد', '962797790001', null, '{admin}');
select tests.create_staff('cfcfcfcf-0000-4000-8000-000000000002', 'فرع الاعتماد', '962797790002', 'SWF', '{branch_staff}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select tests.as_postgres();
insert into ids
select 'count', id from public.stock_counts where status = 'confirmed' limit 1;
-- إذا ما في جرد مؤكد بالـ seed، بنعمل واحد بالفرع
select tests.authenticate_as('cfcfcfcf-0000-4000-8000-000000000002');
insert into ids
select 'count', public.submit_count(tests.location('SWF'),
  format('[{"product_id": "%s", "whole_cakes": 1}]', tests.product('Flan'))::jsonb, now() - interval '1 minute')
where not exists (select 1 from ids where name = 'count');

select throws_ok(
  format($$ select public.admin_approve_count(%L) $$, (select id from ids where name = 'count')),
  '42501', null, 'branch staff cannot approve a count'
);

select tests.authenticate_as('cfcfcfcf-0000-4000-8000-000000000001');
select lives_ok(
  format($$ select public.admin_approve_count(%L, 'اتأكدنا، الفرق حقيقي') $$, (select id from ids where name = 'count')),
  'the admin approves the difference'
);
select lives_ok(
  format($$ select public.admin_approve_count(%L) $$, (select id from ids where name = 'count')),
  'approving twice does nothing'
);
select results_eq(
  format($$ select approved_by, note from public.count_approvals where count_id = %L $$, (select id from ids where name = 'count')),
  $$ values ('cfcfcfcf-0000-4000-8000-000000000001'::uuid, 'اتأكدنا، الفرق حقيقي') $$,
  'the approval keeps who and why'
);
select throws_ok(
  $$ select public.admin_approve_count(gen_random_uuid()) $$,
  '23514', null, 'an unknown count cannot be approved'
);

select tests.as_postgres();
select throws_ok(
  format($$ delete from public.count_approvals where count_id = %L $$, (select id from ids where name = 'count')),
  null, null, 'an approval cannot be deleted'
);

select * from finish();
rollback;
