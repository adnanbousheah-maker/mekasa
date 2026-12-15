-- 15 ديسمبر 2026 (المرحلة 9.1): تغيير حجم تعبئة مع إعادة حساب الجرودات بنفس عدد التعبئات.
begin;
select no_plan();

select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000061', 'أمين', '962793330061', 'FAC', '{storekeeper}');
select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000062', 'أدمن', '962793330062', null, '{admin}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select tests.as_postgres();
insert into public.raw_materials (code, name, base_unit, min_qty) values ('T60', 'مربى تجربة', 'كيلو', 35.7);
insert into ids select 'mat', id from public.raw_materials where code = 'T60';
insert into public.raw_material_units (material_id, unit_name, factor_to_base)
select id, 'كرتونة', 17.85 from public.raw_materials where code = 'T60';
insert into ids select 'carton', u.id from public.raw_material_units u join public.raw_materials m on m.id = u.material_id where m.code = 'T60';

create temp table bodies (n int primary key, body jsonb);
grant all on bodies to authenticated;
insert into bodies
select n, jsonb_build_array(jsonb_build_object('material_id', (select id from ids where name = 'mat'), 'qty', qty)
  || case when by_carton then jsonb_build_object('unit_id', (select id from ids where name = 'carton')) else '{}'::jsonb end)
from (values (1, 2, true), (2, 3, true), (3, 10, false), (4, 1, true)) v(n, qty, by_carton);

-- 4 جرودات: 2 كرتونة، 3 كرتونة، 10 كيلو، 1 كرتونة
select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000061');
select public.submit_raw_count((select body from bodies where n = 1), now() - interval '4 hours');
select public.submit_raw_count((select body from bodies where n = 2), now() - interval '3 hours');
select public.submit_raw_count((select body from bodies where n = 3), now() - interval '2 hours');
select public.submit_raw_count((select body from bodies where n = 4), now() - interval '1 hour');

select tests.as_postgres();
create function pg_temp.lines() returns numeric[] language sql as $$
  select array_agg(l.qty_base order by c.started_at)
  from public.raw_count_lines l join public.raw_counts c on c.id = l.count_id
  where l.material_id = (select id from ids where name = 'mat')
$$;
create function pg_temp.stock_at(ago interval) returns numeric language sql as $$
  select coalesce(sum(qty_base), 0) from public.raw_movements
  where material_id = (select id from ids where name = 'mat') and occurred_at <= now() - ago
$$;
select is(pg_temp.lines(), array[35.7, 53.55, 10, 17.85]::numeric[], 'before: counted with 17.85 per carton');

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000061');
select throws_ok(
  format($$ select public.admin_change_unit_size(%L, 14.28, 'الكرتونة 24 علبة') $$, (select id from ids where name = 'carton')),
  '42501', null, 'only an admin changes a unit size'
);

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000062');
select throws_ok(
  format($$ select public.admin_change_unit_size(%L, 14.28, 'x') $$, (select id from ids where name = 'carton')),
  '23514', null, 'a reason is required'
);
select is(
  public.admin_change_unit_size((select id from ids where name = 'carton'), 14.28, 'الكرتونة 24 علبة مش 30'),
  3, 'three count lines were in cartons'
);

select tests.as_postgres();
select is(pg_temp.lines(), array[28.56, 42.84, 10, 14.28]::numeric[], 'the counts keep the same number of cartons');
select is(pg_temp.stock_at('3 hours 59 minutes'), 28.560, 'stock right after the first count = 2 new cartons');
select is(pg_temp.stock_at('2 hours 59 minutes'), 42.840, 'stock right after the second count = 3 new cartons');
select is(pg_temp.stock_at('1 hour 59 minutes'), 10.000, 'the count in kilos is unchanged');
select is(pg_temp.stock_at('0 seconds'), 14.280, 'current stock = the last count with the new size');
select is((select min_qty from public.raw_materials where code = 'T60'), 28.560, 'the minimum stays 2 cartons');
select is((select factor_to_base from public.raw_material_units where id = (select id from ids where name = 'carton')), 14.28, 'the unit has the new size');
select ok(
  exists (select 1 from public.audit_log a where a.table_name = 'raw_material_units'
          and a.row_id = (select id from ids where name = 'carton')::text
          and a.changed_by = 'b0b0b0b0-0000-4000-8000-000000000062' and a.reason = 'الكرتونة 24 علبة مش 30'),
  'the change is logged with who and why'
);

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000062');
select is(
  public.admin_change_unit_size((select id from ids where name = 'carton'), 14.28, 'نفس الحجم'),
  0, 'the same size changes nothing'
);

select * from finish();
rollback;
