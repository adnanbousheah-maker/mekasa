-- 30 نوفمبر 2026: يوم الطلب بيخلص 5 الصبح، والطلب اللي طلع منه جزء بيضل مفتوح مهما كان يومه.
begin;
select no_plan();

select is(private.request_day('2026-11-30 00:30+03'), date '2026-11-29', 'an order at 00:30 belongs to the day before');
select is(private.request_day('2026-11-30 06:10+03'), date '2026-11-29', 'an order at 6:10 in the morning still belongs to the night before');
select is(private.request_day('2026-11-30 10:00+03'), date '2026-11-30', 'from 10 in the morning it is the new day');
select ok(
  not (select active from cron.job where jobname = 'mekasa-close-partial-requests'),
  'open orders are no longer closed at night'
);

select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000011', 'إخراج', '962793330011', 'FAC', '{dispatcher}');
select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000012', 'فرع', '962793330012', 'SWF', '{branch_staff}');
select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000011');
select tests.as_postgres();
update public.app_settings set factory_dispatch_without_stock = true;

-- طلب من 3 أيام طلع منه جزء: لسا بيطلع الباقي
set local session_replication_role = replica;
insert into public.stock_requests (id, requesting_location_id, supplying_location_id, status, requested_by, requested_at)
values ('b0b0b0b0-0000-4000-8000-0000000000bb', tests.location('SWF'), tests.location('FAC'), 'partial',
        'b0b0b0b0-0000-4000-8000-000000000012', now() - interval '3 days');
insert into public.stock_request_lines (id, request_id, product_id, whole_cakes, loose_pieces, pieces_per_cake_snapshot)
values ('b0b0b0b0-0000-4000-8000-0000000000bc', 'b0b0b0b0-0000-4000-8000-0000000000bb', tests.product('Flan'), 3, 0, 10);
set local session_replication_role = origin;

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000011');
select lives_ok(
  format($$ select public.create_dispatch(%L, '[{"product_id": "%s", "whole_cakes": 3, "request_line_id": "b0b0b0b0-0000-4000-8000-0000000000bc"}]', 'b0b0b0b0-0000-4000-8000-0000000000bb') $$,
    tests.location('SWF'), tests.product('Flan')),
  'the rest of an order from an earlier day still goes out'
);
select is(
  (select status::text from public.stock_requests where id = 'b0b0b0b0-0000-4000-8000-0000000000bb'),
  'dispatched', 'and the order is done'
);

select * from finish();
rollback;
