-- 15 ديسمبر 2026: إلغاء تسجيل إنتاج، إلغاء إخراج ما انستلم، وإلغاء جرد.
begin;
select no_plan();

select tests.create_staff('e5e5e5e5-0000-4000-8000-000000000001', 'أمين', '962793360001', 'FAC', '{storekeeper}');
select tests.create_staff('e5e5e5e5-0000-4000-8000-000000000002', 'أدمن', '962793360002', null, '{admin}');
select tests.create_staff('e5e5e5e5-0000-4000-8000-000000000003', 'مسؤول المصنع', '962793360003', 'FAC', '{factory_manager}');
select tests.create_staff('e5e5e5e5-0000-4000-8000-000000000004', 'موظف فرع', '962793360004', 'JBH', '{branch_staff}');
select tests.create_staff('e5e5e5e5-0000-4000-8000-000000000005', 'أمين ثاني', '962793360005', 'FAC', '{storekeeper}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

create function pg_temp.stock(loc text, product text) returns int language sql as $$
  select coalesce(sum(qty_pieces), 0)::int from public.stock_movements
  where location_id = tests.location(loc) and product_id = tests.product(product)
$$;

select ok(
  (select relrowsecurity from pg_class where oid = 'public.document_voids'::regclass),
  'document_voids has RLS'
);

-- ─── الإنتاج ─────────────────────────────────────────────────────────
-- جرد افتتاحي، وبعده إنتاج مسجّل مرتين بالغلط، وبعده جرد لقى 5 كيكات بس
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000001');
select public.submit_count(tests.location('FAC'), '[]'::jsonb, now() - interval '3 hours');
insert into ids values ('p1', public.record_production(format('[{"product_id": "%s", "whole_cakes": 5}]', tests.product('Flan'))::jsonb, null));
insert into ids values ('p2', public.record_production(format('[{"product_id": "%s", "whole_cakes": 5}]', tests.product('Flan'))::jsonb, null));
select tests.as_postgres();
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000001');
insert into ids values ('c2', public.submit_count(tests.location('FAC'),
  format('[{"product_id": "%s", "production_date": "%s", "whole_cakes": 5}]', tests.product('Flan'), public.amman_today())::jsonb,
  clock_timestamp()));
select tests.as_postgres();
select is(pg_temp.stock('FAC', 'Flan'), 50, 'before: the count shows 5 cakes');

select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000005');
select throws_ok(
  format($$ select public.void_production(%L) $$, (select id from ids where name = 'p1')),
  '42501', null, 'another storekeeper cannot cancel it'
);
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000001');
select lives_ok(
  format($$ select public.void_production(%L) $$, (select id from ids where name = 'p1')),
  'the storekeeper cancels their own record within 15 minutes'
);
select throws_ok(
  format($$ select public.void_production(%L) $$, (select id from ids where name = 'p1')),
  '23514', null, 'it cannot be cancelled twice'
);
select tests.as_postgres();
select is(pg_temp.stock('FAC', 'Flan'), 50, 'after: the stock still matches the count');
select is(
  (select coalesce(sum(m.qty_pieces), 0)::int from public.stock_movements m
   join public.stock_count_lines l on l.id = m.count_line_id
   where l.count_id = (select id from ids where name = 'c2')),
  0, 'the later count no longer shows a shortage'
);
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000002');
select is(
  (select produced_cakes from public.report_locations(public.amman_today() - 1, public.amman_today())
   where location_id = tests.location('FAC')),
  5::numeric, 'the reports count the production once'
);
select tests.as_postgres();

-- بعد ربع ساعة: الأمين ما بيقدر، الأدمن بيقدر مع سبب
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000002');
select throws_ok(
  format($$ select public.void_production(%L, '') $$, (select id from ids where name = 'p2')),
  '23514', null, 'the admin needs a reason'
);

-- ─── الإخراج ─────────────────────────────────────────────────────────
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000004');
insert into ids values ('req', public.create_request(
  format('[{"product_id": "%s", "whole_cakes": 2, "suggested_pieces": 20}]', tests.product('Flan'))::jsonb, null, null, null));
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000003');
insert into ids values ('d1', public.create_dispatch(
  tests.location('JBH'),
  format('[{"product_id": "%s", "whole_cakes": 2, "request_line_id": "%s"}]', tests.product('Flan'),
    (select id from public.stock_request_lines where request_id = (select id from ids where name = 'req')))::jsonb,
  (select id from ids where name = 'req'), null, false, 'سائق'));
select tests.as_postgres();
select is(pg_temp.stock('FAC', 'Flan'), 30, 'the dispatch took 2 cakes');

select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000004');
select throws_ok(
  format($$ select public.cancel_dispatch(%L, 'غلط') $$, (select id from ids where name = 'd1')),
  '42501', null, 'the branch cannot cancel a dispatch'
);
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000003');
select throws_ok(
  format($$ select public.cancel_dispatch(%L, '') $$, (select id from ids where name = 'd1')),
  '23514', null, 'a reason is required'
);
select lives_ok(
  format($$ select public.cancel_dispatch(%L, 'ما طلع، السيارة ما إجت') $$, (select id from ids where name = 'd1')),
  'the factory manager cancels a dispatch that was not received'
);
select tests.as_postgres();
-- (كل الاختبار بنفس الـ transaction، فوقت الإخراج قبل جرد c2، والعكس راح على c2)
select is(pg_temp.stock('FAC', 'Flan'), 30, 'a later count exists, so the stock stays as counted');
select is(
  (select sum(qty_pieces)::int from public.stock_movements m
   where m.movement_type = 'admin_correction' and m.correction_audit_id = (
     select reversal_audit_id from public.document_voids where document_id = (select id from ids where name = 'd1'))
     and m.location_id = tests.location('FAC')),
  20, 'the dispatched cakes are put back at the dispatch time'
);
select is(
  (select status::text from public.stock_requests where id = (select id from ids where name = 'req')),
  'sent', 'the request goes back to the factory'
);
select is(
  (select status::text from public.dispatches where id = (select id from ids where name = 'd1')),
  'cancelled', 'the dispatch is cancelled'
);
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000002');
select is(
  (select dispatched_cakes from public.report_locations(public.amman_today() - 1, public.amman_today())
   where location_id = tests.location('FAC')),
  0::numeric, 'the reports do not count the cancelled dispatch'
);
select tests.as_postgres();
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000004');
select throws_ok(
  format($$ select public.receive_dispatch(%L, '[]'::jsonb) $$, (select id from ids where name = 'd1')),
  null, null, 'a cancelled dispatch cannot be received'
);

-- ─── الجرد ───────────────────────────────────────────────────────────
-- جرد ثالث بالغلط (لقى كيكة)، والأدمن بيلغيه: الستوك بيرجع 3 كيكات
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000001');
insert into ids values ('c3', public.submit_count(tests.location('FAC'),
  format('[{"product_id": "%s", "production_date": "%s", "whole_cakes": 1}]', tests.product('Flan'), public.amman_today())::jsonb,
  clock_timestamp()));
select tests.as_postgres();
select is(pg_temp.stock('FAC', 'Flan'), 10, 'the wrong count says 1 cake');

select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000003');
select throws_ok(
  format($$ select public.void_count(%L, 'غلط') $$, (select id from ids where name = 'c3')),
  '42501', null, 'only the admin cancels a count'
);
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000002');
select lives_ok(
  format($$ select public.void_count(%L, 'انعدّ غلط') $$, (select id from ids where name = 'c3')),
  'the admin cancels the count'
);
select tests.as_postgres();
select is(pg_temp.stock('FAC', 'Flan'), 30, 'with no later count, the stock goes back to what it was before that count');
select is(
  (select is_voided from public.v_count_list where id = (select id from ids where name = 'c3')),
  true, 'the count list marks it cancelled'
);
select throws_ok(
  format($$ update public.stock_count_lines set whole_cakes = 4 where count_id = %L $$, (select id from ids where name = 'c3')),
  '23514', null, 'a cancelled count cannot be edited'
);

-- جرد قديم بيتلغى وفي جرد بعده: الستوك بيضل متل آخر جرد
select tests.authenticate_as('e5e5e5e5-0000-4000-8000-000000000002');
select lives_ok(
  format($$ select public.void_count(%L, 'جرد مكرر') $$, (select id from ids where name = 'c2')),
  'cancelling an older count'
);
select tests.as_postgres();
select is(pg_temp.stock('FAC', 'Flan'), 50, 'with no later count left, the stock is as before c2 (50 = 2 productions − p1 − dispatch back)');
select throws_ok(
  $$ delete from public.document_voids $$,
  null, null, 'voids cannot be deleted'
);

select * from finish();
rollback;
