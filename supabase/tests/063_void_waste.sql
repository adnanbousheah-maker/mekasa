-- 18 ديسمبر 2026: إلغاء تالف (الأدمن بس، مع سبب).
begin;
select no_plan();

select tests.create_staff('f6f6f6f6-0000-4000-8000-000000000001', 'موظف فرع', '962793370001', 'JBH', '{branch_staff}');
select tests.create_staff('f6f6f6f6-0000-4000-8000-000000000002', 'أدمن', '962793370002', null, '{admin}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

create function pg_temp.stock(product text) returns int language sql as $$
  select coalesce(sum(qty_pieces), 0)::int from public.stock_movements
  where location_id = tests.location('JBH') and product_id = tests.product(product)
$$;

select ok(
  (select relrowsecurity from pg_class where oid = 'public.waste_voids'::regclass),
  'waste_voids has RLS'
);

-- رصيد افتتاحي 3 كيكات، بعده تالف كيكة، بعده جرد لقى كيكتين
select tests.authenticate_as('f6f6f6f6-0000-4000-8000-000000000001');
select public.submit_count(tests.location('JBH'),
  format('[{"product_id": "%s", "whole_cakes": 3}]', tests.product('Flan'))::jsonb, now() - interval '3 hours');
insert into ids values ('w', public.log_waste(
  tests.location('JBH'), tests.product('Flan'), 'cake', 1,
  (select id from public.lookup_options where list_key = 'waste_reasons' and code = 'broken'), null,
  null, tests.location('JBH') || '/2026-12-18/w.jpg'));
select tests.as_postgres();
select tests.authenticate_as('f6f6f6f6-0000-4000-8000-000000000001');
insert into ids values ('c2', public.submit_count(tests.location('JBH'),
  format('[{"product_id": "%s", "whole_cakes": 2}]', tests.product('Flan'))::jsonb, clock_timestamp()));
select tests.as_postgres();
select is(pg_temp.stock('Flan'), 20, 'before: the count shows 2 cakes');

select tests.authenticate_as('f6f6f6f6-0000-4000-8000-000000000001');
select throws_ok(
  format($$ select public.void_waste(%L, 'غلط بالتسجيل') $$, (select id from ids where name = 'w')),
  '42501', null, 'branch staff cannot cancel waste'
);
select tests.authenticate_as('f6f6f6f6-0000-4000-8000-000000000002');
select throws_ok(
  format($$ select public.void_waste(%L, '') $$, (select id from ids where name = 'w')),
  '23514', null, 'the admin needs a reason'
);
select lives_ok(
  format($$ select public.void_waste(%L, 'غلط بالتسجيل') $$, (select id from ids where name = 'w')),
  'the admin cancels the waste'
);
select throws_ok(
  format($$ select public.void_waste(%L, 'غلط بالتسجيل') $$, (select id from ids where name = 'w')),
  '23514', null, 'it cannot be cancelled twice'
);
select is(
  (select waste_cakes from public.report_locations(public.amman_today() - 1, public.amman_today())
   where location_id = tests.location('JBH')),
  0::numeric, 'the reports no longer count the waste'
);
select is(
  (select sum(waste_pieces)::int from public.report_products(public.amman_today() - 1, public.amman_today())
   where product_id = tests.product('Flan')),
  0, 'per product too'
);
select tests.as_postgres();
select is(pg_temp.stock('Flan'), 20, 'after: the stock still matches the later count');
select is(
  (select coalesce(sum(m.qty_pieces), 0)::int from public.stock_movements m
   join public.stock_count_lines l on l.id = m.count_line_id
   where l.count_id = (select id from ids where name = 'c2')),
  -10, 'the later count now shows the cake as missing'
);
select is((select count(*)::int from public.waste_records where id = (select id from ids where name = 'w')), 1,
  'the waste record stays');
select is(
  (select reason from public.audit_log where table_name = 'waste_records' and row_id = (select id from ids where name = 'w')::text),
  'غلط بالتسجيل', 'the cancellation is in the audit log'
);

select * from finish();
rollback;
