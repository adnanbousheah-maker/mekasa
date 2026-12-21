-- 21 ديسمبر: أسعار المواد الأولية، للأدمن والمدير العام بس.
begin;
select no_plan();

select tests.create_staff('c6c6c6c6-0000-4000-8000-000000000001', 'أدمن', '962796400001', null, '{admin}');
select tests.create_staff('c6c6c6c6-0000-4000-8000-000000000002', 'مدير عام', '962796400002', null, '{general_manager}');
select tests.create_staff('c6c6c6c6-0000-4000-8000-000000000003', 'أمين', '962796400003', 'FAC', '{storekeeper}');
select tests.create_staff('c6c6c6c6-0000-4000-8000-000000000004', 'مشتريات', '962796400004', 'FAC', '{purchasing}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select tests.as_postgres();
insert into public.raw_materials (code, name, base_unit) values ('T64', 'سكر تجربة', 'كيلو');
insert into ids select 'sugar', id from public.raw_materials where code = 'T64';
insert into public.raw_material_units (material_id, unit_name, factor_to_base)
  values ((select id from ids where name = 'sugar'), 'شوال', 50);
insert into ids select 'bag', id from public.raw_material_units where material_id = (select id from ids where name = 'sugar');
insert into public.raw_materials (code, name, base_unit) values ('T65', 'مادة ثانية', 'كيلو');
insert into public.raw_material_units (material_id, unit_name, factor_to_base)
  values ((select id from public.raw_materials where code = 'T65'), 'كرتونة', 10);
insert into ids select 'other_unit', u.id from public.raw_material_units u join public.raw_materials m on m.id = u.material_id where m.code = 'T65';

select tests.authenticate_as('c6c6c6c6-0000-4000-8000-000000000003');
select throws_ok(
  format($$ select public.set_raw_material_price(%L, null, 1) $$, (select id from ids where name = 'sugar')),
  '42501', null, 'the storekeeper cannot set a price'
);

select tests.authenticate_as('c6c6c6c6-0000-4000-8000-000000000002');
select throws_ok(
  format($$ select public.set_raw_material_price(%L, null, 1) $$, (select id from ids where name = 'sugar')),
  '42501', null, 'the general manager reads prices but does not set them'
);

select tests.authenticate_as('c6c6c6c6-0000-4000-8000-000000000001');
select throws_ok(
  format($$ select public.set_raw_material_price(%L, %L, 5) $$, (select id from ids where name = 'sugar'), (select id from ids where name = 'other_unit')),
  '23514', null, 'a pack of another material is refused'
);
select throws_ok(
  format($$ select public.set_raw_material_price(%L, null, -1) $$, (select id from ids where name = 'sugar')),
  '23514', null, 'a negative price is refused'
);
select lives_ok(
  format($$ select public.set_raw_material_price(%L, null, 0.6) $$, (select id from ids where name = 'sugar')),
  'the admin sets a price per kilo'
);
select lives_ok(
  format($$ select public.set_raw_material_price(%L, %L, 24.5) $$, (select id from ids where name = 'sugar'), (select id from ids where name = 'bag')),
  'then a price per 50 kilo bag'
);
select is(
  (select price_per_base from public.v_raw_material_prices where material_id = (select id from ids where name = 'sugar')),
  0.49::numeric, 'the latest price wins, per kilo'
);
select is(
  (select unit_name from public.v_raw_material_prices where material_id = (select id from ids where name = 'sugar')),
  'شوال', 'and it keeps the pack it was written in'
);
select is(
  (select count(*)::int from public.raw_material_prices where material_id = (select id from ids where name = 'sugar')),
  2, 'the old price stays for the history'
);
select throws_ok(
  format($$ update public.raw_material_prices set price = 1 where material_id = %L $$, (select id from ids where name = 'sugar')),
  '42501', null, 'prices are not edited in place'
);

select tests.authenticate_as('c6c6c6c6-0000-4000-8000-000000000002');
select is(
  (select count(*)::int from public.v_raw_material_prices where material_id = (select id from ids where name = 'sugar')),
  1, 'the general manager sees the price'
);

select tests.authenticate_as('c6c6c6c6-0000-4000-8000-000000000003');
select is(
  (select count(*)::int from public.raw_material_prices), 0, 'the storekeeper sees no prices'
);
select tests.authenticate_as('c6c6c6c6-0000-4000-8000-000000000004');
select is(
  (select count(*)::int from public.v_raw_material_prices), 0, 'purchasing sees no prices'
);

select * from finish();
rollback;
