-- 7 ديسمبر 2026: الصفحة الرئيسية للموظف بدالة وحدة (home_summary)، بصلاحيات الموظف نفسه.
begin;
select no_plan();

select tests.create_staff('5e5e5e5e-0000-4000-8000-000000000001', 'فرع الرئيسية', '962795000001', 'SWF', '{branch_staff}');
select tests.create_staff('5e5e5e5e-0000-4000-8000-000000000002', 'مصنع الرئيسية', '962795000002', 'FAC', '{storekeeper,dispatcher}');

-- المهام والمرتجعات شغّالة مشان كل أجزاء الدالة تنفحص
update public.app_settings set feature_tasks = true, returns_enabled = true;

select tests.authenticate_as('5e5e5e5e-0000-4000-8000-000000000001');
create temp table b as
select public.home_summary((select id from public.locations where code = 'SWF'), '{branch_staff}') as h;
select ok((select h ? 'branch' and not h ? 'factory' from b), 'a branch gets the branch part only');
select ok((select h ? 'slot' and h ? 'tasks' and h ? 'monthly' from b), 'a branch gets its slot, tasks and monthly counts');
select is((select (h -> 'tasks' ->> 'total')::int from b), 0, 'no tasks for the test branch');
select is(
  (select public.home_summary((select id from public.locations where code = 'FAC'), '{branch_staff}') ? 'factory'),
  true,
  'asking for the factory runs under RLS (the factory part is there but its rows are hidden)'
);
select is(
  (select public.home_summary((select id from public.locations where code = 'FAC'), '{branch_staff}')
     -> 'factory' ->> 'pendingRequests')::int,
  0,
  'a branch cannot count the factory requests'
);

select tests.authenticate_as('5e5e5e5e-0000-4000-8000-000000000002');
create temp table f as
select public.home_summary((select id from public.locations where code = 'FAC'), '{storekeeper,dispatcher}') as h;
select ok((select h ? 'factory' and not h ? 'branch' from f), 'the factory gets the factory part');
select is((select (h -> 'factory' ->> 'returnsEnabled')::boolean from f), true, 'returns are on');
select ok((select jsonb_typeof(h -> 'factory' -> 'rawBelowMin') = 'array' from f), 'raw materials below their minimum');
select ok(
  (select not h ? 'packaging' from f),
  'no packaging part without the packaging keeper role'
);

-- ─── نواقص طلبية اليوم (27 ديسمبر) ───────────────────────────────────
reset role;
create temp table req (id uuid);
grant all on req to authenticated;
select tests.authenticate_as('5e5e5e5e-0000-4000-8000-000000000002');
select public.record_production(format('[{"product_id": "%s", "whole_cakes": 9}, {"product_id": "%s", "whole_cakes": 9}]',
  tests.product('Flan'), tests.product('Latte'))::jsonb, null);
select tests.authenticate_as('5e5e5e5e-0000-4000-8000-000000000001');
insert into req select public.create_request(format('[{"product_id": "%s", "whole_cakes": 3}, {"product_id": "%s", "whole_cakes": 2}]',
  tests.product('Flan'), tests.product('Latte'))::jsonb, null);
create function pg_temp.short(loc text, part text) returns jsonb language sql as $$
  select public.home_summary(l.id, '{}') -> part -> 'shortages' from public.locations l where l.code = loc
$$;
select is(pg_temp.short('SWF', 'branch'), '[]'::jsonb, 'nothing is missing before anything leaves');
select tests.authenticate_as('5e5e5e5e-0000-4000-8000-000000000002');
select public.create_dispatch(tests.location('SWF'), (
  select jsonb_agg(jsonb_build_object('product_id', l.product_id, 'whole_cakes', 2, 'request_line_id', l.id))
  from public.stock_request_lines l where l.request_id = (select id from req)
), (select id from req), null, false, 'سائق');
select is(pg_temp.short('FAC', 'factory'), '["Flan"]'::jsonb, 'the factory sees the item that is short');
select tests.authenticate_as('5e5e5e5e-0000-4000-8000-000000000001');
select is(pg_temp.short('SWF', 'branch'), '["Flan"]'::jsonb, 'the branch sees the item that is short');
select tests.authenticate_as('5e5e5e5e-0000-4000-8000-000000000002');
select public.create_dispatch(tests.location('SWF'), (
  select jsonb_agg(jsonb_build_object('product_id', l.product_id, 'whole_cakes', 1, 'request_line_id', l.id))
  from public.stock_request_lines l where l.request_id = (select id from req) and l.product_id = tests.product('Flan')
), (select id from req), null, false, 'سائق');
select is(pg_temp.short('FAC', 'factory'), '[]'::jsonb, 'nothing is missing once the rest leaves');

reset role;
select throws_ok(
  $$ set local role anon; select public.home_summary(null, '{}') $$,
  '42501', null, 'anon cannot call it'
);

select * from finish();
rollback;
