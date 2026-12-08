-- 8 ديسمبر: جرد المواد الساعة 1 الظهر بيغطّي موعد جرد المواد اليومي الساعة 8 المسا.
begin;
select no_plan();

select tests.create_staff('f0f0f0f0-0000-4000-8000-000000000053', 'أمين', '962793370053', 'FAC', '{storekeeper}');

select tests.as_postgres();
select jsonb_agg(jsonb_build_object('material_id', id, 'unit_id', null, 'qty', 0)) as all_lines
from public.raw_materials where is_active \gset

select ok(
  not private.monthly_count_done(tests.location('FAC'), 'raw', public.count_day_today(), now() + interval '7 hours'),
  'not done before any raw count'
);

select tests.authenticate_as('f0f0f0f0-0000-4000-8000-000000000053');
select lives_ok(
  format($$ select public.submit_raw_count(%L::jsonb) $$, :'all_lines'),
  'a full raw count early in the day'
);

select tests.as_postgres();
select ok(
  private.monthly_count_done(tests.location('FAC'), 'raw', public.count_day_today(), now() + interval '7 hours'),
  'a raw count hours before the daily time still counts as done'
);

-- مادة جديدة ما انعدّت: لسا مش كامل
insert into public.raw_materials (code, name, base_unit) values ('T5301', 'مادة جديدة', 'كيلو');
select ok(
  not private.monthly_count_done(tests.location('FAC'), 'raw', public.count_day_today(), now() + interval '7 hours'),
  'every active material still has to be counted'
);

select * from finish();
rollback;
