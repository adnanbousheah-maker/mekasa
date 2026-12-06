-- 6 ديسمبر 2026: الحروف مع طلب الفرع من المصنع (بدون كمية ولا ستوك).
begin;
select no_plan();

select tests.create_staff('cececece-0000-4000-8000-000000000001', 'فرع الحروف', '962797780001', 'SWF', '{branch_staff}');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

select is(private.normalize_letters('b a A z 1 ب'), 'ABZ', 'letters are upper case, sorted and without repeats');
select is(private.normalize_letters('  '), null, 'no letters is null');

select tests.authenticate_as('cececece-0000-4000-8000-000000000001');
insert into ids values ('first', public.create_request(
  format('[{"product_id": "%s", "whole_cakes": 1}]', tests.product('Flan'))::jsonb, null, '[]', 'mka'));

select is(
  (select letters from public.stock_requests where id = (select id from ids where name = 'first')),
  'AKM', 'the request keeps the letters'
);
select is(
  (select count(*)::int from public.stock_movements m
   join public.stock_request_lines l on l.request_id = (select id from ids where name = 'first')
   where m.product_id = l.product_id and m.location_id = tests.location('SWF')),
  0, 'letters and the request do not move stock'
);

insert into ids values ('plain', public.create_request(
  format('[{"product_id": "%s", "whole_cakes": 1}]', tests.product('Flan'))::jsonb));
select is(
  (select letters from public.stock_requests where id = (select id from ids where name = 'plain')),
  null, 'a request without letters has none (the setting does not leak)'
);

-- التعديل بيكتب الحروف من جديد
insert into ids values ('edited', public.edit_request(
  (select id from ids where name = 'first'),
  format('[{"product_id": "%s", "whole_cakes": 2}]', tests.product('Flan'))::jsonb, null, '[]', 'XY'));
select is(
  (select letters from public.stock_requests where id = (select id from ids where name = 'edited')),
  'XY', 'an edit carries the new letters'
);

select throws_ok(
  format($$ select public.create_request('[{"product_id": "%s", "loose_pieces": 3}]'::jsonb, null, '[]', 'A') $$,
    tests.product('Cake Box')),
  '23514', null, 'letters come from the factory only, not with a packaging request'
);

-- الحروف ما بتتغير بعد الإرسال
select tests.as_postgres();
select throws_ok(
  format($$ update public.stock_requests set letters = 'Q' where id = %L $$, (select id from ids where name = 'edited')),
  '23001', null, 'letters cannot change after sending'
);

select ok(
  not has_function_privilege('authenticated', 'public.create_request_before_letters(jsonb, text, jsonb)', 'execute'),
  'the old create_request is closed'
);

select * from finish();
rollback;
