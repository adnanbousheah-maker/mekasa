-- 2 ديسمبر: الأدمن بيصحّح جرد مواد أولية مؤكد، والستوك الحالي بيضل متل آخر جرد.
begin;
select no_plan();

select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000021', 'أمين', '962793330021', 'FAC', '{storekeeper}');
select tests.create_staff('b0b0b0b0-0000-4000-8000-000000000022', 'أدمن', '962793330022', null, '{admin}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select tests.as_postgres();
insert into public.raw_materials (code, name, base_unit) values ('T44', 'حليب تجربة', 'علبة');
insert into ids select 'mat', id from public.raw_materials where code = 'T44';
insert into public.raw_material_units (material_id, unit_name, factor_to_base)
select id, 'كرتونة', 24 from public.raw_materials where code = 'T44';
insert into ids select 'carton', u.id from public.raw_material_units u join public.raw_materials m on m.id = u.material_id where m.code = 'T44';

-- جردين: الأول 4 كراتين (96 علبة) بالغلط، والثاني 39 علبة
select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000021');
select public.submit_raw_count(
  jsonb_build_array(jsonb_build_object('material_id', (select id from ids where name = 'mat'), 'unit_id', (select id from ids where name = 'carton'), 'qty', 4)),
  now() - interval '2 hours');
select public.submit_raw_count(
  jsonb_build_array(jsonb_build_object('material_id', (select id from ids where name = 'mat'), 'qty', 39)),
  now() - interval '1 hour');

select tests.as_postgres();
insert into ids select 'line1', l.id from public.raw_count_lines l join public.raw_counts c on c.id = l.count_id
  where l.material_id = (select id from ids where name = 'mat') order by c.started_at limit 1;

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000021');
select throws_ok(
  format($$ select public.admin_correct_raw_count_line(%L, null, 4, 'كانت علب') $$, (select id from ids where name = 'line1')),
  '42501', null, 'only an admin corrects a raw count'
);

select tests.authenticate_as('b0b0b0b0-0000-4000-8000-000000000022');
select throws_ok(
  format($$ select public.admin_correct_raw_count_line(%L, null, 4, 'x') $$, (select id from ids where name = 'line1')),
  '23514', null, 'a reason is required'
);
select lives_ok(
  format($$ select public.admin_correct_raw_count_line(%L, null, 4, 'كانت 4 علب مش كراتين') $$, (select id from ids where name = 'line1')),
  'the admin corrects 4 cartons to 4 tins'
);

select tests.as_postgres();
select is((select qty_base from public.raw_count_lines where id = (select id from ids where name = 'line1')), 4.000, 'the line is 4 tins now');
select is(
  (select sum(qty_base) from public.raw_movements where material_id = (select id from ids where name = 'mat')),
  39.000, 'the stock stays as the last count'
);
select ok(
  exists (select 1 from public.audit_log a where a.table_name = 'raw_count_lines' and a.row_id = (select id from ids where name = 'line1')::text
          and a.changed_by = 'b0b0b0b0-0000-4000-8000-000000000022' and a.reason = 'كانت 4 علب مش كراتين'),
  'the correction is logged with who and why'
);

select * from finish();
rollback;
