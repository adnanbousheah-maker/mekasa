-- 11 ديسمبر: حساب المشتريات. أمين المستودع بيطلب شراء، المشتريات بيعمل أمر شراء، والاستلام على الأمر.
begin;
select no_plan();
-- الدالة القديمة مسكّرة من 14 ديسمبر (التطبيق ما بيناديها)، فالفحص بيفتحها جوا هالـ transaction بس
grant execute on function public.create_purchase_request(jsonb, text) to authenticated;
grant execute on function public.cancel_purchase_request(uuid) to authenticated;
grant execute on function public.mark_purchase_request_seen(uuid) to authenticated;
grant execute on function public.decline_purchase_request(uuid, text) to authenticated;
grant execute on function public.save_purchase_order(uuid, text, date, jsonb, text) to authenticated;
grant execute on function public.send_purchase_order(uuid) to authenticated;

select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000061', 'مشتريات', '962793330061', null, '{purchasing}');
select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000062', 'أمين', '962793330062', 'FAC', '{storekeeper}');
select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000063', 'فرع', '962793330063', 'SWF', '{branch_staff}');
select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000064', 'إخراج', '962793330064', 'FAC', '{dispatcher}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select tests.as_postgres();
insert into public.raw_materials (code, name, base_unit, min_qty) values ('T61', 'سكر تجربة', 'كيلو', 100);
insert into ids select 'sugar', id from public.raw_materials where code = 'T61';
insert into public.raw_material_units (material_id, unit_name, factor_to_base)
  values ((select id from ids where name = 'sugar'), 'شوال', 50);
insert into ids select 'sack', id from public.raw_material_units where material_id = (select id from ids where name = 'sugar');

select lives_ok(
  $$ select private.assert_roles_match_location('b0b0b0b0-0000-4000-8000-000000000061') $$,
  'purchasing needs no location'
);

-- ─── طلب الشراء ─────────────────────────────────────────────────────
select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000063');
select throws_ok(
  format($$ select public.create_purchase_request('[{"material_id": "%s", "qty": 1}]') $$, (select id from ids where name = 'sugar')),
  '42501', null, 'a branch cannot ask purchasing'
);
select is((select count(*)::int from public.purchase_requests), 0, 'a branch does not see purchase requests');

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000062');
insert into ids values ('req', public.create_purchase_request(
  format('[{"material_id": "%s", "unit_id": "%s", "qty": 3, "urgent": true}]',
    (select id from ids where name = 'sugar'), (select id from ids where name = 'sack'))::jsonb, 'خلص السكر'));
select is(
  (select qty_base from public.purchase_request_lines where request_id = (select id from ids where name = 'req')),
  150.000, 'three sacks are saved as 150 kilo'
);
select throws_ok(
  format($$ select public.mark_purchase_request_seen(%L) $$, (select id from ids where name = 'req')),
  '42501', null, 'the storekeeper does not mark it seen'
);

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000061');
select is((select count(*)::int from public.purchase_requests where id = (select id from ids where name = 'req')), 1, 'purchasing sees the request');
select is((public.purchasing_summary() ->> 'urgentRequests')::int, 1, 'the home counts one urgent request');
select lives_ok(format($$ select public.mark_purchase_request_seen(%L) $$, (select id from ids where name = 'req')), 'purchasing marks it seen');
select is((select status from public.purchase_requests where id = (select id from ids where name = 'req')), 'seen', 'the request is seen');
select is(
  (select requested from public.v_purchase_materials where material_id = (select id from ids where name = 'sugar')),
  150.000, 'the shortage list shows what the storekeeper asked for'
);

-- ─── أمر الشراء ─────────────────────────────────────────────────────
select throws_ok(
  format($$ select public.save_purchase_order(null, '', null, '[{"material_id": "%s", "qty": 1}]') $$, (select id from ids where name = 'sugar')),
  '23514', null, 'the supplier is required'
);
insert into ids values ('po', public.save_purchase_order(
  null, 'مورد السكر', public.amman_today() + 1,
  format('[{"material_id": "%s", "unit_id": "%s", "qty": 3, "request_line_id": "%s"}]',
    (select id from ids where name = 'sugar'), (select id from ids where name = 'sack'),
    (select id from public.purchase_request_lines where request_id = (select id from ids where name = 'req')))::jsonb));
select matches((select number from public.purchase_orders where id = (select id from ids where name = 'po')), '^PO-\d{4}$', 'the order gets an easy number');
select is((select status from public.purchase_requests where id = (select id from ids where name = 'req')), 'seen', 'a draft does not order the request yet');
select lives_ok(format($$ select public.send_purchase_order(%L) $$, (select id from ids where name = 'po')), 'purchasing sends the order');
select is((select status from public.purchase_requests where id = (select id from ids where name = 'req')), 'ordered', 'the request is ordered');
select is(
  (select on_the_way from public.v_purchase_materials where material_id = (select id from ids where name = 'sugar')),
  150.000, 'the sugar is on the way'
);
select throws_ok(
  format($$ select public.save_purchase_order(%L, 'مورد', null, '[{"material_id": "%s", "qty": 1}]') $$,
    (select id from ids where name = 'po'), (select id from ids where name = 'sugar')),
  '23514', null, 'a sent order cannot be edited'
);

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000064');
select is((select count(*)::int from public.purchase_orders), 0, 'a dispatcher does not see purchase orders');

-- ─── الاستلام على الأمر ──────────────────────────────────────────────
select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000062');
select is((select count(*)::int from public.purchase_orders where id = (select id from ids where name = 'po')), 1, 'the storekeeper sees the order');
select throws_like(
  format($$ select public.record_raw_receipt('[{"material_id": "%s", "unit_id": "%s", "qty": 4}]', null, null, %L) $$,
    (select id from ids where name = 'sugar'), (select id from ids where name = 'sack'), (select id from ids where name = 'po')),
  'more than ordered', 'four sacks is more than the three ordered'
);
select lives_ok(
  format($$ select public.record_raw_receipt('[{"material_id": "%s", "unit_id": "%s", "qty": 2}]', null, null, %L) $$,
    (select id from ids where name = 'sugar'), (select id from ids where name = 'sack'), (select id from ids where name = 'po')),
  'two sacks arrive'
);
select is((select status from public.purchase_orders where id = (select id from ids where name = 'po')), 'partly_received', 'the order is partly received');
select is(
  (select supplier_name from public.raw_movements where material_id = (select id from ids where name = 'sugar') order by id desc limit 1),
  'مورد السكر', 'the receipt takes the supplier of the order'
);
select lives_ok(
  format($$ select public.record_raw_receipt('[{"material_id": "%s", "unit_id": "%s", "qty": 2}]', null, null, %L, true) $$,
    (select id from ids where name = 'sugar'), (select id from ids where name = 'sack'), (select id from ids where name = 'po')),
  'one extra sack is fine once confirmed'
);
select is((select status from public.purchase_orders where id = (select id from ids where name = 'po')), 'received', 'the order is received');
select lives_ok(
  format($$ select public.record_raw_receipt('[{"material_id": "%s", "qty": 5}]', 'بيض') $$, (select id from ids where name = 'sugar')),
  'a receipt without an order still works (eggs every day)'
);

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000061');
select is(
  (select count(*)::int from public.raw_movements where material_id = (select id from ids where name = 'sugar')),
  3, 'purchasing sees the receipts'
);
select is((public.purchasing_summary() ->> 'openOrders')::int, 0, 'no open orders left');
select throws_ok(
  format($$ select public.cancel_purchase_order(%L, 'غلط') $$, (select id from ids where name = 'po')),
  '23514', null, 'a received order cannot be cancelled'
);

-- إلغاء أمر بيرجّع الطلب لـ"انشاف"
insert into ids values ('req2', null);
select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000062');
update ids set id = public.create_purchase_request(format('[{"material_id": "%s", "qty": 10}]', (select id from ids where name = 'sugar'))::jsonb)
  where name = 'req2';
select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000061');
insert into ids values ('po2', public.save_purchase_order(null, 'مورد', null,
  format('[{"material_id": "%s", "qty": 10, "request_line_id": "%s"}]', (select id from ids where name = 'sugar'),
    (select id from public.purchase_request_lines where request_id = (select id from ids where name = 'req2')))::jsonb));
select public.send_purchase_order((select id from ids where name = 'po2'));
select is((select status from public.purchase_requests where id = (select id from ids where name = 'req2')), 'ordered', 'the second request is ordered');
select throws_ok(
  format($$ select public.cancel_purchase_order(%L, '') $$, (select id from ids where name = 'po2')),
  '23514', null, 'cancelling a sent order needs a reason'
);
select lives_ok(format($$ select public.cancel_purchase_order(%L, 'المورد سكّر') $$, (select id from ids where name = 'po2')), 'purchasing cancels the order');
select is((select status from public.purchase_requests where id = (select id from ids where name = 'req2')), 'seen', 'the request goes back to seen');
select throws_ok(
  format($$ select public.decline_purchase_request(%L, 'لا') $$, (select id from ids where name = 'req2')),
  '23514', null, 'declining needs a real reason'
);
select lives_ok(format($$ select public.decline_purchase_request(%L, 'في عنا كفاية') $$, (select id from ids where name = 'req2')), 'purchasing declines it');

-- ─── 12 ديسمبر: المشتريات بيسجّل شو اشترى بالسعر ─────────────────────
select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000062');
select throws_ok(
  format($$ select public.record_purchase('[{"material_id": "%s", "qty": 1, "unit_price": 1}]', public.amman_today()) $$, (select id from ids where name = 'sugar')),
  '42501', null, 'the storekeeper does not record purchases'
);
select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000061');
select throws_like(
  format($$ select public.record_purchase('[{"material_id": "%s", "qty": 1}]', public.amman_today()) $$, (select id from ids where name = 'sugar')),
  'the price is required', 'every material needs a price'
);
select throws_like(
  format($$ select public.record_purchase('[{"material_id": "%s", "qty": 1, "unit_price": 1}]', public.amman_today() + 1) $$, (select id from ids where name = 'sugar')),
  'the purchase date is not valid', 'a purchase is not in the future'
);
insert into ids values ('buy', public.record_purchase(
  format('[{"material_id": "%s", "unit_id": "%s", "qty": 2, "unit_price": 31.5}]',
    (select id from ids where name = 'sugar'), (select id from ids where name = 'sack'))::jsonb,
  public.amman_today() - 1));
select is(
  (select row(o.status, o.bought_on, l.qty_base, l.unit_price)::text from public.purchase_orders o
   join public.purchase_order_lines l on l.order_id = o.id where o.id = (select id from ids where name = 'buy')),
  row('sent', public.amman_today() - 1, 100::numeric(12,3), 31.5::numeric(12,3))::text,
  'the purchase waits for receiving, with its day and price'
);
select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000062');
select lives_ok(
  format($$ select public.record_raw_receipt('[{"material_id": "%s", "unit_id": "%s", "qty": 2}]', null, null, %L) $$,
    (select id from ids where name = 'sugar'), (select id from ids where name = 'sack'), (select id from ids where name = 'buy')),
  'the storekeeper receives the purchase'
);
select is((select status from public.purchase_orders where id = (select id from ids where name = 'buy')), 'received', 'the purchase is received');

select tests.as_postgres();
select ok(not has_function_privilege('anon', 'public.record_purchase(jsonb, date, text)', 'execute'), 'anon cannot record purchases');
select ok(not has_function_privilege('authenticated', 'public.record_raw_receipt_before_po(jsonb, text, text)', 'execute'), 'the old receipt function is closed');

select * from finish();
rollback;
