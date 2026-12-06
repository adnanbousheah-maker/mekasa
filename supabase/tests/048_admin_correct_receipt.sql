-- 6 ديسمبر 2026: الأدمن بيصحح كمية سطر استلام بسبب، والستوك الحالي بيضل متل آخر جرد بعده.
begin;
select no_plan();

select tests.create_staff('cdcdcdcd-0000-4000-8000-000000000001', 'أدمن الاستلام', '962797800001', null, '{admin}');
select tests.create_staff('cdcdcdcd-0000-4000-8000-000000000002', 'فرع الاستلام', '962797800002', 'SWF', '{branch_staff}');
select tests.create_staff('cdcdcdcd-0000-4000-8000-000000000003', 'مصنع الاستلام', '962797800003', 'FAC', '{dispatcher,storekeeper}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select tests.authenticate_as('cdcdcdcd-0000-4000-8000-000000000003');
select public.record_production(format('[{"product_id": "%s", "whole_cakes": 6}]', tests.product('Pecan'))::jsonb);
insert into ids values ('dispatch', public.create_dispatch(
  tests.location('SWF'), format('[{"product_id": "%s", "whole_cakes": 3}]', tests.product('Pecan'))::jsonb));

-- الفرع سجّل صفر بالغلط
select tests.authenticate_as('cdcdcdcd-0000-4000-8000-000000000002');
select public.receive_dispatch((select id from ids where name = 'dispatch'),
  format('[{"dispatch_line_id": "%s", "whole_cakes": 0}]',
    (select id from public.dispatch_lines where dispatch_id = (select id from ids where name = 'dispatch')))::jsonb);
insert into ids select 'line', rl.id from public.receipt_lines rl
  join public.receipts r on r.id = rl.receipt_id where r.dispatch_id = (select id from ids where name = 'dispatch');

-- الاستلام قبل دقيقتين، مشان الجرد يكون بعده
select tests.as_postgres();
set local session_replication_role = replica;
update public.receipts set received_at = now() - interval '2 minutes'
where dispatch_id = (select id from ids where name = 'dispatch');
set local session_replication_role = origin;

select tests.authenticate_as('cdcdcdcd-0000-4000-8000-000000000002');
select throws_ok(
  format($$ select public.admin_correct_receipt_line(%L, 3, 0, 'استلموا ثلاث كيكات') $$, (select id from ids where name = 'line')),
  '42501', null, 'branch staff cannot correct a receipt'
);
select tests.as_postgres();
select throws_ok(
  format($$ update public.receipt_lines set whole_cakes = 3 where id = %L $$, (select id from ids where name = 'line')),
  '23001', null, 'the quantity cannot change outside the admin function'
);
select tests.authenticate_as('cdcdcdcd-0000-4000-8000-000000000002');

select tests.authenticate_as('cdcdcdcd-0000-4000-8000-000000000001');
select throws_ok(
  format($$ select public.admin_correct_receipt_line(%L, 3, 0, 'لا') $$, (select id from ids where name = 'line')),
  '23514', null, 'a reason is required'
);
select lives_ok(
  format($$ select public.admin_correct_receipt_line(%L, 3, 0, 'استلموا ثلاث كيكات') $$, (select id from ids where name = 'line')),
  'the admin corrects the receipt to three cakes'
);
select results_eq(
  format($$ select qty_pieces, resolution::text from public.receipt_lines where id = %L $$, (select id from ids where name = 'line')),
  $$ values (30, null::text) $$,
  'the line now says 30 pieces and the old decision is cleared'
);
select results_eq(
  format($$ select old_values ->> 'whole_cakes', reason from public.audit_log
            where table_name = 'receipt_lines' and row_id = %L order by id desc limit 1 $$, (select id from ids where name = 'line')),
  $$ values ('0', 'استلموا ثلاث كيكات') $$,
  'the original value and the reason stay in the audit log'
);
select is(
  (select sum(qty_pieces)::int from public.stock_movements
   where location_id = tests.location('SWF') and product_id = tests.product('Pecan')),
  30, 'the branch stock grows by the correction'
);

-- جرد بعد الاستلام، وبعدين تصحيح ثاني: الستوك الحالي بيضل متل الجرد
select tests.authenticate_as('cdcdcdcd-0000-4000-8000-000000000002');
select public.submit_count(tests.location('SWF'),
  format('[{"product_id": "%s", "whole_cakes": 3}]', tests.product('Pecan'))::jsonb, now() - interval '1 minute');

select tests.authenticate_as('cdcdcdcd-0000-4000-8000-000000000001');
select lives_ok(
  format($$ select public.admin_correct_receipt_line(%L, 2, 0, 'طلعوا كيكتين بس') $$, (select id from ids where name = 'line')),
  'a second correction after a count'
);
select is(
  (select sum(qty_pieces)::int from public.stock_movements
   where location_id = tests.location('SWF') and product_id = tests.product('Pecan')),
  30, 'the current stock still matches the later count'
);
select results_eq(
  $$ select movement_type::text, qty_pieces from public.stock_movements
     where location_id = tests.location('SWF') and product_id = tests.product('Pecan') and correction_audit_id is not null
     order by id $$,
  $$ values ('admin_correction', 30), ('admin_correction', -10), ('count_adjustment', 10) $$,
  'the difference moves to the receipt time, and back on the next count'
);

select throws_ok(
  format($$ select public.admin_correct_receipt_line(%L, 0, 5, 'قطع') $$,
    (select rl.id from public.receipt_lines rl join public.receipts r on r.id = rl.receipt_id
     join public.locations l on l.id = r.location_id where l.kind = 'factory' limit 1)),
  null, null, 'a receipt at the factory is not corrected here'
) where exists (select 1 from public.receipts r join public.locations l on l.id = r.location_id where l.kind = 'factory');

select * from finish();
rollback;
