-- 8 ديسمبر: الفروع بتطلب الحليب السائل بالكرتونة. الطلب بالوحدة الأساسية، بس عدد كامل من الكراتين.
begin;
select no_plan();

select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000052', 'فرع', '962793330052', 'SWF', '{branch_staff}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select tests.as_postgres();
insert into public.raw_materials (code, name, base_unit, branch_orderable) values ('T52', 'حليب تجربة', 'لتر', true);
insert into public.raw_materials (code, name, base_unit) values ('T53', 'مادة ثانية', 'كيلو');
insert into ids select 'milk', id from public.raw_materials where code = 'T52';
insert into ids select 'other', id from public.raw_materials where code = 'T53';
insert into public.raw_material_units (material_id, unit_name, factor_to_base)
  values ((select id from ids where name = 'milk'), 'كرتونة', 12);
insert into public.raw_material_units (material_id, unit_name, factor_to_base)
  values ((select id from ids where name = 'other'), 'كيس', 25);
insert into ids select 'carton', id from public.raw_material_units where unit_name = 'كرتونة'
  and material_id = (select id from ids where name = 'milk');
insert into ids select 'bag', id from public.raw_material_units where unit_name = 'كيس'
  and material_id = (select id from ids where name = 'other');

select throws_ok(
  format($$ update public.raw_materials set branch_order_unit_id = %L where id = %L $$,
    (select id from ids where name = 'bag'), (select id from ids where name = 'milk')),
  '23514', null, 'the order unit must belong to the same material'
);
select lives_ok(
  format($$ update public.raw_materials set branch_order_unit_id = %L where id = %L $$,
    (select id from ids where name = 'carton'), (select id from ids where name = 'milk')),
  'milk is ordered by the carton'
);

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000052');
select throws_ok(
  format($$ select public.create_raw_request('[{"material_id": "%s", "qty": 50}]') $$, (select id from ids where name = 'milk')),
  '23514', null, '50 liters is not whole cartons'
);
select lives_ok(
  format($$ select public.create_raw_request('[{"material_id": "%s", "qty": 48}]') $$, (select id from ids where name = 'milk')),
  'four cartons (48 liters) are fine'
);

select * from finish();
rollback;
