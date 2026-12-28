-- 28 ديسمبر 2026: المتبقي بالمصنع بعد إخراج الطلبيات (خطة الإنتاج).
begin;
select no_plan();

select tests.create_staff('66666666-0000-4000-8000-000000000001', 'مصنع المتبقي', '962796600001', 'FAC', '{storekeeper,dispatcher}');
select tests.create_staff('66666666-0000-4000-8000-000000000002', 'فرع المتبقي', '962796600002', 'SWF', '{branch_staff}');
create temp table d as
select public.amman_today() as today, tests.product('Flan') as flan,
  (select id from public.locations where code = 'FAC') as fac,
  (select id from public.locations where code = 'SWF') as swf;
grant select on d to authenticated;

-- دفعات: مبارح 50، منتهية 30، اليوم 40، ومفرّزة قديمة 20
create temp table bs (name text, id uuid);
with b as (
  insert into public.batches (product_id, production_date, is_frozen)
  select flan, today - 1, false from d union all
  select flan, today - 20, false from d union all
  select flan, today, false from d union all
  select flan, today - 15, true from d
  returning id, production_date, is_frozen
)
insert into bs
select case when b.is_frozen then 'frozen' when b.production_date = d.today then 'today'
            when b.production_date = d.today - 1 then 'yesterday' else 'expired' end, b.id
from b cross join d;
-- الحركات مباشرة بدون مستندات الإنتاج (الدالة ما بتقرأهم)
set local session_replication_role = replica;
insert into public.stock_movements (occurred_at, location_id, product_id, batch_id, qty_pieces, movement_type, production_line_id, created_by)
select now() - interval '1 minute', d.fac, d.flan, bs.id,
  case bs.name when 'yesterday' then 50 when 'expired' then 30 when 'today' then 40 else 20 end,
  'production', gen_random_uuid(), '66666666-0000-4000-8000-000000000001'
from bs cross join d;
set local session_replication_role = origin;

create temp table r (step int, product_id uuid, dispatch_id uuid, qty_pieces int);
grant all on r to authenticated;
select tests.authenticate_as('66666666-0000-4000-8000-000000000001');
insert into r select 1, * from public.factory_remaining((select today from d));
select is((select qty_pieces from r where step = 1 and dispatch_id is null and product_id = (select flan from d)), 70,
  'old batches and frozen cakes only: no expired cakes, and not what was made today');
select is((select qty_pieces from public.factory_remaining((select today + 1 from d))
           where dispatch_id is null and product_id = (select flan from d)), 110,
  'tomorrow, what was made today is left over');

select public.create_dispatch((select swf from d), jsonb_build_array(jsonb_build_object('product_id', (select flan from d), 'whole_cakes', 2)));
insert into r select 2, * from public.factory_remaining((select today from d));
select is((select qty_pieces from r where step = 2 and dispatch_id is null and product_id = (select flan from d)), 50,
  'what left is gone');
select is((select sum(qty_pieces)::int from r where step = 2 and dispatch_id is not null and product_id = (select flan from d)), 20,
  'and the function says which dispatch took it');

select tests.authenticate_as('66666666-0000-4000-8000-000000000002');
select is_empty('select * from public.factory_remaining(public.amman_today())', 'a branch does not see the factory stock');
reset role;
select ok(not has_function_privilege('anon', 'public.factory_remaining(date)', 'execute'), 'not for anon');

select * from finish();
rollback;
