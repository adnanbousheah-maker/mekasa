-- 7 ديسمبر 2026: "وصل الباقي". موظف الفرع بيسجّل الناقص اللي وصل بعدين، لحد اللي طلع بس.
begin;
select no_plan();

select tests.create_staff('cececece-0000-4000-8000-000000000001', 'فرع الباقي', '962797810001', 'SWF', '{branch_staff}');
select tests.create_staff('cececece-0000-4000-8000-000000000002', 'فرع ثاني', '962797810002', 'JBH', '{branch_staff}');
select tests.create_staff('cececece-0000-4000-8000-000000000003', 'مصنع الباقي', '962797810003', 'FAC', '{dispatcher,storekeeper}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select tests.authenticate_as('cececece-0000-4000-8000-000000000003');
select public.record_production(format('[{"product_id": "%s", "whole_cakes": 6}]', tests.product('Pecan'))::jsonb);
insert into ids values ('dispatch', public.create_dispatch(
  tests.location('SWF'), format('[{"product_id": "%s", "whole_cakes": 3}]', tests.product('Pecan'))::jsonb));

-- وصل كيكتين من ثلاث
select tests.authenticate_as('cececece-0000-4000-8000-000000000001');
select public.receive_dispatch((select id from ids where name = 'dispatch'),
  format('[{"dispatch_line_id": "%s", "whole_cakes": 2}]',
    (select id from public.dispatch_lines where dispatch_id = (select id from ids where name = 'dispatch')))::jsonb);
insert into ids select 'line', rl.id from public.receipt_lines rl
  join public.receipts r on r.id = rl.receipt_id where r.dispatch_id = (select id from ids where name = 'dispatch');

select tests.authenticate_as('cececece-0000-4000-8000-000000000002');
select throws_ok(
  format($$ select public.receive_remainder(%L, 1, 0) $$, (select id from ids where name = 'line')),
  '42501', null, 'another branch cannot add to this receipt'
);

select tests.authenticate_as('cececece-0000-4000-8000-000000000001');
select throws_ok(
  format($$ select public.receive_remainder(%L, 2, 0) $$, (select id from ids where name = 'line')),
  '23514', null, 'more than what was missing is rejected'
);
select throws_ok(
  format($$ select public.receive_remainder(%L, 0, 0) $$, (select id from ids where name = 'line')),
  '23514', null, 'zero is rejected'
);
select is(
  public.receive_remainder((select id from ids where name = 'line'), 0, 4),
  6, 'four pieces arrived, six still missing'
);
select is(
  public.receive_remainder((select id from ids where name = 'line'), 0, 6),
  0, 'the rest arrived'
);
select is(
  (select qty_pieces from public.receipt_lines where id = (select id from ids where name = 'line')),
  30, 'the receipt line now has everything that left'
);
select is(
  (select sum(qty_pieces)::int from public.stock_movements
   where location_id = tests.location('SWF') and product_id = tests.product('Pecan')),
  30, 'the branch stock grows by what arrived later'
);
select tests.as_postgres();
select is(
  (select count(*)::int from public.audit_log
   where table_name = 'receipt_lines' and row_id = (select id from ids where name = 'line')::text
     and reason = 'وصل الباقي بعد الاستلام'),
  2, 'each addition is in the audit log'
);
select tests.authenticate_as('cececece-0000-4000-8000-000000000001');
select throws_ok(
  format($$ select public.receive_remainder(%L, 0, 1) $$, (select id from ids where name = 'line')),
  '23514', null, 'nothing is missing any more'
);

select tests.as_postgres();
select throws_ok(
  format($$ update public.receipt_lines set loose_pieces = 1 where id = %L $$, (select id from ids where name = 'line')),
  '23001', null, 'the quantity still cannot change directly'
);

select * from finish();
rollback;
