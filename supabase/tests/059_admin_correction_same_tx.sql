-- 15 ديسمبر 2026 (المرحلة 3.6): حركة admin_correction لازم سطر سجل التعديلات تبعها ينكتب بنفس العملية.
begin;
select plan(2);

create temp table ids (name text primary key, id bigint);

-- سطر سجل قديم (امبارح) ما بيكفي
with a as (
  insert into public.audit_log (table_name, row_id, action, reason, changed_at)
  values ('stock_count_lines', 'x', 'update', 'قديم', now() - interval '1 day')
  returning id
)
insert into ids select 'old', id from a;

select throws_ok(
  format($$
    insert into public.stock_movements (location_id, product_id, qty_pieces, movement_type, occurred_at, correction_audit_id)
    values (%L, %L, 10, 'admin_correction', now(), %s)
  $$, tests.location('JBH'), tests.product('Flan'), (select id from ids where name = 'old')),
  '23514',
  'admin_correction needs an audit row from the same transaction',
  'an old audit row cannot back a new correction'
);

-- سطر من نفس العملية بيكفي
with a as (
  insert into public.audit_log (table_name, row_id, action, reason)
  values ('stock_count_lines', 'x', 'update', 'هلا')
  returning id
)
insert into ids select 'now', id from a;

select lives_ok(
  format($$
    insert into public.stock_movements (location_id, product_id, qty_pieces, movement_type, occurred_at, correction_audit_id)
    values (%L, %L, 10, 'admin_correction', now(), %s)
  $$, tests.location('JBH'), tests.product('Flan'), (select id from ids where name = 'now')),
  'an audit row from the same transaction is accepted'
);

select * from finish();
rollback;
