begin;
select plan(3);

select has_column('public', 'products', 'whole_unit_label', 'products has whole_unit_label');

select throws_ok(
  $$ insert into public.products (name_en, sell_mode, whole_unit_label) values ('WUL pieces', 'pieces_only', 'بوكس') $$,
  '23514', null, 'pieces-only products cannot have a whole unit');

select lives_ok(
  $$ insert into public.products (name_en, sell_mode, pieces_per_cake, whole_unit_label) values ('WUL box', 'whole_and_pieces', 36, 'بوكس') $$,
  'whole products can have a whole unit');

select * from finish();
rollback;
