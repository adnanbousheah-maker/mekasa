-- 2 ديسمبر: الفرع بيطلب مواد خام من المصنع، والطلّعة بتنخصم من ستوك المواد بالمصنع.
begin;
select no_plan();

select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000031', 'فرع', '962793330031', 'SWF', '{branch_staff}');
select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000032', 'أمين', '962793330032', 'FAC', '{storekeeper}');
select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000033', 'فرع ثاني', '962793330033', 'JBH', '{branch_staff}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select tests.as_postgres();
insert into public.raw_materials (code, name, base_unit, branch_orderable) values ('T45', 'كاكاو تجربة', 'كيلو', true);
insert into public.raw_materials (code, name, base_unit) values ('T46', 'مادة مصنع بس', 'كيلو');
insert into ids select 'cocoa', id from public.raw_materials where code = 'T45';
insert into ids select 'other', id from public.raw_materials where code = 'T46';

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000031');
select throws_ok(
  format($$ select public.create_raw_request('[{"material_id": "%s", "qty": 2}]') $$, (select id from ids where name = 'other')),
  '23514', null, 'a material the admin did not open for branches cannot be ordered'
);
insert into ids values ('req', public.create_raw_request(format('[{"material_id": "%s", "qty": 2.5}]', (select id from ids where name = 'cocoa'))::jsonb));
select is((select status from public.raw_requests where id = (select id from ids where name = 'req')), 'sent', 'the branch orders 2.5 kilo');

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000033');
select is((select count(*)::int from public.raw_requests where id = (select id from ids where name = 'req')), 0, 'another branch does not see it');
select throws_ok(
  format($$ select public.dispatch_raw_request(%L, null) $$, (select id from ids where name = 'req')),
  '42501', null, 'a branch cannot send it'
);

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000032');
select is((select count(*)::int from public.raw_requests where id = (select id from ids where name = 'req')), 1, 'the factory sees it');
select lives_ok(
  format($$ select public.dispatch_raw_request(%L, jsonb_build_array(jsonb_build_object('line_id', (select id from public.raw_request_lines where request_id = %L), 'sent', 2))) $$,
    (select id from ids where name = 'req'), (select id from ids where name = 'req')),
  'the storekeeper sends 2 kilo'
);

select tests.as_postgres();
select is((select status from public.raw_requests where id = (select id from ids where name = 'req')), 'dispatched', 'the order is out');
select is(
  (select sum(qty_base) from public.raw_movements where material_id = (select id from ids where name = 'cocoa') and location_id = tests.location('FAC')),
  -2.000, 'the factory raw stock goes down by what was sent'
);

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000031');
select throws_ok(
  format($$ select public.cancel_raw_request(%L) $$, (select id from ids where name = 'req')),
  '23514', null, 'a sent order cannot be cancelled'
);

select * from finish();
rollback;
