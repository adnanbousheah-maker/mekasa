-- 14 ديسمبر 2026: جرد مواد بدأ قبل آخر جرد مواد مؤكد بينرفض (stale_count).
begin;
select no_plan();

select tests.create_staff('5c5c5c5c-0000-4000-8000-000000000001', 'أمين قديم', '962797830001', 'FAC', '{storekeeper}');
select tests.authenticate_as('5c5c5c5c-0000-4000-8000-000000000001');

select public.submit_raw_count(
  (select jsonb_agg(jsonb_build_object('material_id', m.id, 'qty', 5)) from (select id from public.raw_materials where is_active limit 1) m),
  now() - interval '1 hour');

select throws_ok(
  format($$ select public.submit_raw_count(%L::jsonb, now() - interval '2 hours') $$,
    (select jsonb_agg(jsonb_build_object('material_id', m.id, 'qty', 4)) from (select id from public.raw_materials where is_active limit 1) m)),
  '23514', null, 'a count started before the last confirmed one is refused'
);
select lives_ok(
  format($$ select public.submit_raw_count(%L::jsonb) $$,
    (select jsonb_agg(jsonb_build_object('material_id', m.id, 'qty', 4)) from (select id from public.raw_materials where is_active limit 1) m)),
  'a newer count is fine'
);

select * from finish();
rollback;
