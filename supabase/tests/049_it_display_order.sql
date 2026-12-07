-- 7 ديسمبر 2026: سوبر أدمن IT بيرتّب المواد الأولية والأصناف.
begin;
select no_plan();

select tests.create_staff('4d4d4d4d-0000-4000-8000-000000000001', 'IT الترتيب', '962797900001', null, '{admin,it_admin}');
select tests.create_staff('4d4d4d4d-0000-4000-8000-000000000002', 'أدمن الترتيب', '962797900002', null, '{admin}');

create temp table ids as
select array_agg(id order by sort_order desc, name_en) as cake from public.products where kind = 'cake';
grant all on ids to authenticated;

select tests.authenticate_as('4d4d4d4d-0000-4000-8000-000000000002');
select throws_ok(
  $$ select public.it_set_display_order('cake', (select cake from ids)) $$,
  '42501', null, 'a plain admin cannot reorder'
);

select tests.authenticate_as('4d4d4d4d-0000-4000-8000-000000000001');
select lives_ok(
  $$ select public.it_set_display_order('cake', (select cake from ids)) $$,
  'IT reverses the cake order'
);
select is(
  (select array_agg(id order by sort_order) from public.products where kind = 'cake'),
  (select cake from ids),
  'the cakes now come in the new order'
);
select ok(
  exists (select 1 from public.audit_log where table_name = 'products' and reason = 'ترتيب العرض (IT)'),
  'the change is in the audit log'
);
select throws_ok(
  $$ select public.it_set_display_order('sauce', (select cake from ids)) $$,
  '23514', null, 'a cake cannot be ordered in the sauces list'
);
select throws_ok(
  $$ select public.it_set_display_order('cake', array[(select cake[1] from ids), (select cake[1] from ids)]) $$,
  '23514', null, 'an item cannot repeat'
);
select lives_ok(
  $$ select public.it_set_display_order('raw', (select array_agg(id order by name) from public.raw_materials)) $$,
  'IT orders the raw materials'
) where exists (select 1 from public.raw_materials);

select * from finish();
rollback;
