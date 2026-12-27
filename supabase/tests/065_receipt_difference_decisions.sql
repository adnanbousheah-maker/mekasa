-- 27 ديسمبر 2026: الفرق بالاستلام: استلمه فرع ثاني، أو ما طلع من المصنع أصلاً.
begin;
select no_plan();

select tests.create_staff('e7e7e7e7-0000-4000-8000-000000000001', 'أمين', '962793370001', 'FAC', '{storekeeper,dispatcher}');
select tests.create_staff('e7e7e7e7-0000-4000-8000-000000000002', 'أدمن', '962793370002', null, '{admin}');
select tests.create_staff('e7e7e7e7-0000-4000-8000-000000000003', 'موظف الجبيهة', '962793370003', 'JBH', '{branch_staff}');
select tests.create_staff('e7e7e7e7-0000-4000-8000-000000000004', 'موظف دابوق', '962793370004', 'DBQ', '{branch_staff}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

create function pg_temp.stock(loc text) returns int language sql security definer as $$
  select coalesce(sum(qty_pieces), 0)::int from public.stock_movements
  where location_id = tests.location(loc) and product_id = tests.product('Flan')
$$;
create function pg_temp.id(n text) returns uuid language sql security definer as $$ select id from ids where name = n $$;
-- سطر الاستلام تبع إخراج
create function pg_temp.line(n text) returns uuid language sql security definer as $$
  select rl.id from public.receipt_lines rl join public.dispatch_lines dl on dl.id = rl.dispatch_line_id
  where dl.dispatch_id = pg_temp.id(n)
$$;
create function pg_temp.send(n text, loc text, cakes int) returns void language plpgsql as $$
begin
  perform tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000001');
  insert into ids values (n, public.create_dispatch(tests.location(loc),
    format('[{"product_id": "%s", "whole_cakes": %s}]', tests.product('Flan'), cakes)::jsonb, null, null, false, 'سائق'));
  perform tests.as_postgres();
end $$;
create function pg_temp.receive(n text, who uuid, cakes int) returns void language plpgsql as $$
declare l uuid;
begin
  select id into l from public.dispatch_lines where dispatch_id = pg_temp.id(n);
  perform tests.authenticate_as(who);
  perform public.receive_dispatch(pg_temp.id(n),
    format('[{"dispatch_line_id": "%s", "whole_cakes": %s}]', l, cakes)::jsonb);
  perform tests.as_postgres();
end $$;

-- دوال هالملف بتنتنادى بجلسة الموظف كمان
grant execute on all functions in schema pg_temp to authenticated;

select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000001');
select public.submit_count(tests.location('FAC'), '[]'::jsonb, now() - interval '3 hours');
select public.record_production(format('[{"product_id": "%s", "whole_cakes": 50}]', tests.product('Flan'))::jsonb, null);
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000003');
select public.submit_count(tests.location('JBH'), '[]'::jsonb, now() - interval '3 hours');
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000004');
select public.submit_count(tests.location('DBQ'), '[]'::jsonb, now() - interval '3 hours');
select tests.as_postgres();

-- ─── ما طلعت من المصنع ───────────────────────────────────────────────
select pg_temp.send('a', 'JBH', 5);
select pg_temp.receive('a', 'e7e7e7e7-0000-4000-8000-000000000003', 3);
select is(pg_temp.stock('FAC'), 450, 'the factory is short 5 cakes');

select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000003');
select throws_ok(
  format($$ select public.admin_decide_receipt_difference(%L, 'not_sent') $$, pg_temp.line('a')),
  '42501', null, 'a branch cannot decide'
);
select throws_ok(
  format($$ select public.admin_reopen_receipt_difference(%L) $$, pg_temp.line('a')),
  '42501', null, 'a branch cannot reopen'
);
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000002');
select throws_ok(
  format($$ select public.admin_decide_receipt_difference(%L, 'waste') $$, pg_temp.line('a')),
  '23514', null, 'only the two stock decisions are taken here'
);
select is(public.admin_decide_receipt_difference(pg_temp.line('a'), 'not_sent'), 0, 'the admin says it never left');
select tests.as_postgres();
select is(pg_temp.stock('FAC'), 470, 'the 2 cakes are back at the factory');
select is(pg_temp.stock('JBH'), 30, 'the branch keeps what it received');
select is(
  (select count(*)::int from public.stock_movements m where m.location_id = tests.location('FAC')
     and m.movement_type = 'admin_correction' and m.batch_id = tests.batch('Flan', public.amman_today())),
  1, 'they are back in the batch they came from'
);
select is(
  (select reason from public.audit_log where table_name = 'receipt_lines' and row_id = pg_temp.line('a')::text order by id desc limit 1),
  'الناقص ما طلع أصلاً', 'the audit log says why'
);

-- القرار مقفول: ما بينعاد، والكمية ما بتتغير من تحته
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000002');
select throws_ok(
  format($$ select public.admin_decide_receipt_difference(%L, 'not_sent') $$, pg_temp.line('a')),
  '23514', null, 'it cannot be decided twice'
);
select throws_ok(
  format($$ select public.admin_correct_receipt_line(%L, 5, 0, 'وصلوا') $$, pg_temp.line('a')),
  '23514', 'this difference was already decided', 'the received quantity is locked while decided'
);
select throws_ok(
  format($$ select public.admin_resolve_receipt_line(%L, 'waste') $$, pg_temp.line('a')),
  '23514', 'this difference was already decided', 'another resolution cannot overwrite it'
);
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000003');
select throws_ok(
  format($$ select public.receive_remainder(%L, 1, 0) $$, pg_temp.line('a')),
  '23514', 'this difference was already decided', 'the branch cannot add the rest on top'
);

-- فك القرار
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000002');
select lives_ok(format($$ select public.admin_reopen_receipt_difference(%L) $$, pg_temp.line('a')), 'the admin undoes it');
select tests.as_postgres();
select is(pg_temp.stock('FAC'), 450, 'the factory stock is back as it was');
select is((select resolution from public.receipt_lines where id = pg_temp.line('a')), null, 'the difference is open again');

-- ─── استلمها فرع ثاني (وما سجّلها) ───────────────────────────────────
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000002');
select throws_ok(
  format($$ select public.admin_decide_receipt_difference(%L, 'other_branch', %L) $$, pg_temp.line('a'), tests.location('JBH')),
  '23514', 'choose another branch', 'the receiving branch is not another branch'
);
select throws_ok(
  format($$ select public.admin_decide_receipt_difference(%L, 'other_branch') $$, pg_temp.line('a')),
  '23514', 'choose another branch', 'a branch must be chosen'
);
select is(public.admin_decide_receipt_difference(pg_temp.line('a'), 'other_branch', tests.location('DBQ')), 0,
  'the other branch had not recorded it');
select tests.as_postgres();
select is(pg_temp.stock('DBQ'), 20, 'the 2 cakes are added to the other branch');
select is(pg_temp.stock('FAC'), 450, 'the factory does not change');

-- ─── الفرع الثاني سجّلها زيادة: الفرقين بينحلوا مع بعض بدون ما ينحسبوا مرتين ──
select pg_temp.send('b', 'JBH', 4);
select pg_temp.send('c', 'DBQ', 4);
select pg_temp.receive('b', 'e7e7e7e7-0000-4000-8000-000000000003', 1);
select pg_temp.receive('c', 'e7e7e7e7-0000-4000-8000-000000000004', 6);
select is(pg_temp.stock('DBQ'), 80, 'the other branch already has the 2 extra cakes');
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000002');
select is(public.admin_decide_receipt_difference(pg_temp.line('b'), 'other_branch', tests.location('DBQ')), 20,
  '20 of the 30 pieces match the extra at the other branch');
select tests.as_postgres();
select is(pg_temp.stock('DBQ'), 90, 'only the unmatched cake is added');
select is((select resolution::text from public.receipt_lines where id = pg_temp.line('c')), 'other_branch', 'its extra is settled too');

select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000002');
select lives_ok(format($$ select public.admin_reopen_receipt_difference(%L) $$, pg_temp.line('c')), 'undoing from the matched side');
select tests.as_postgres();
select is(pg_temp.stock('DBQ'), 80, 'takes the added cake back');
select is(
  (select count(*)::int from public.receipt_lines where id in (pg_temp.line('b'), pg_temp.line('c')) and resolution is null),
  2, 'and opens both differences'
);

-- ─── الزيادة ─────────────────────────────────────────────────────────
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000002');
select public.admin_decide_receipt_difference(pg_temp.line('c'), 'not_sent');
select tests.as_postgres();
select is(pg_temp.stock('FAC'), 350, 'more left the factory than was recorded: 450 - 80 - 20');

-- ─── بعد جرد: الستوك الحالي ما بيتغير ────────────────────────────────
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000004');
select public.submit_count(tests.location('DBQ'),
  format('[{"product_id": "%s", "whole_cakes": 9}]', tests.product('Flan'))::jsonb, clock_timestamp());
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000002');
select public.admin_decide_receipt_difference(pg_temp.line('b'), 'other_branch', tests.location('DBQ'));
select tests.as_postgres();
select is(pg_temp.stock('DBQ'), 90, 'a later count already saw the cakes, so the stock stays as counted');
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000002');
select public.admin_reopen_receipt_difference(pg_temp.line('b'));
select tests.as_postgres();
select is(pg_temp.stock('DBQ'), 90, 'and it stays after undoing');

-- القرار القديم (بدون حركات) بينفك كمان
select tests.authenticate_as('e7e7e7e7-0000-4000-8000-000000000002');
select public.admin_resolve_receipt_line(pg_temp.line('b'), 'resolved');
select public.admin_reopen_receipt_difference(pg_temp.line('b'));
select tests.as_postgres();
select is((select resolution from public.receipt_lines where id = pg_temp.line('b')), null, 'a plain decision reopens');

select * from finish();
rollback;
