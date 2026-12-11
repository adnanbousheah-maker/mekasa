-- 11 ديسمبر 2026: حساب مسؤول المشتريات (الخطة docs/plan-2026-12-11-purchasing.md، المراحل 1–3).
-- المشتريات بيشوف المواد الأولية بالمصنع والاستلامات والفواتير، وبيستلم طلبات شراء من أمين المستودع،
-- وبيعمل أوامر شراء للموردين. أمين المستودع بيستلم على الأمر، والمستلم = مجموع حركات الاستلام المربوطة
-- بسطر الأمر (ما في عمود "مستلم" بينعدّل).

-- ─── الدور بدون موقع ─────────────────────────────────────────────────
create or replace function private.assert_roles_match_location(target_staff uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  bad_role public.app_role;
begin
  select r.role into bad_role
  from public.staff_roles r
  join public.staff s on s.id = r.staff_id
  left join public.locations l on l.id = s.location_id
  where r.staff_id = target_staff
    and case r.role
          when 'admin' then false
          when 'it_admin' then false
          when 'general_manager' then false
          when 'purchasing' then false
          when 'branch_staff' then l.kind is distinct from 'branch'
          when 'branch_manager' then l.kind is distinct from 'branch'
          when 'packaging_keeper' then l.id is null
          else l.kind is distinct from 'factory'
        end
  limit 1;

  if bad_role is not null then
    raise exception 'role % does not match the staff member''s location', bad_role
      using errcode = 'check_violation';
  end if;
end;
$$;

-- المصنع (وين المواد الأولية)
create function private.factory_location()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select l.id from public.locations l where l.kind = 'factory' and l.is_active order by l.created_at limit 1
$$;

-- مين بيشوف المشتريات: المشتريات، أمين المستودع (ومسؤول المصنع)، والأدمن والمدير العام
create function private.can_see_purchasing()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('purchasing') or private.has_role('storekeeper') or private.can_read_all()
$$;

-- مين بيكتب المشتريات (الأوامر والرد على الطلبات)
create function private.is_purchasing()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role('purchasing') or private.is_admin()
$$;

revoke execute on function private.factory_location(), private.can_see_purchasing(), private.is_purchasing()
  from public, anon;
grant execute on function private.factory_location(), private.can_see_purchasing(), private.is_purchasing()
  to authenticated, service_role;

-- ─── القراءة: حركات المواد والفواتير ─────────────────────────────────
-- المشتريات ما إله موقع، فـ visible_location_ids ما بتعطيه المصنع (وما بدنا يشوف ستوك الكيك).
create policy "purchasing reads raw movements" on public.raw_movements
  for select to authenticated using ((select private.has_role('purchasing')));

create policy "purchasing reads invoices" on storage.objects
  for select to authenticated using (bucket_id = 'invoices' and (select private.has_role('purchasing')));

-- ─── طلب شراء من المستودع ────────────────────────────────────────────
create table public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id),
  requested_by uuid not null references public.staff (id),
  requested_at timestamptz not null default now(),
  note text check (note is null or length(trim(note)) between 1 and 300),
  status text not null default 'sent'
    check (status in ('sent', 'seen', 'ordered', 'partly_ordered', 'declined', 'cancelled')),
  seen_by uuid references public.staff (id),
  seen_at timestamptz,
  decided_by uuid references public.staff (id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or length(trim(decision_note)) between 3 and 300),
  constraint declined_has_reason check (status <> 'declined' or decision_note is not null)
);

create index purchase_requests_open_idx on public.purchase_requests (requested_at desc)
  where status in ('sent', 'seen');
create index purchase_requests_time_idx on public.purchase_requests (requested_at desc);

create table public.purchase_request_lines (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.purchase_requests (id),
  material_id uuid not null references public.raw_materials (id),
  qty_base numeric(12, 3) not null check (qty_base > 0 and qty_base <= 100000),
  entered_unit_id uuid references public.raw_material_units (id),
  entered_qty numeric(12, 3) not null check (entered_qty > 0),
  urgent boolean not null default false,
  -- الموجود وقت الطلب (للتاريخ)
  stock_at_request numeric(14, 3),
  note text check (note is null or length(trim(note)) between 1 and 200),
  unique (request_id, material_id)
);

-- ─── أمر شراء ───────────────────────────────────────────────────────
create sequence public.purchase_order_number_seq;

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique
    default ('PO-' || lpad(nextval('public.purchase_order_number_seq')::text, 4, '0')),
  supplier_name text not null check (length(trim(supplier_name)) between 1 and 80),
  supplier_option_id uuid references public.lookup_options (id),
  location_id uuid not null references public.locations (id),
  expected_on date,
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'partly_received', 'received', 'closed', 'cancelled')),
  note text check (note is null or length(trim(note)) between 1 and 300),
  created_by uuid not null references public.staff (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_by uuid references public.staff (id),
  sent_at timestamptz,
  closed_by uuid references public.staff (id),
  closed_at timestamptz,
  closed_reason text check (closed_reason is null or length(trim(closed_reason)) between 3 and 300),
  constraint sent_has_time check (status = 'draft' or status = 'cancelled' or sent_at is not null),
  constraint closed_has_reason check (status <> 'closed' or closed_reason is not null)
);

create index purchase_orders_open_idx on public.purchase_orders (expected_on)
  where status in ('sent', 'partly_received');
create index purchase_orders_time_idx on public.purchase_orders (created_at desc);

-- اسم المورد بيرتبط بخياره بقائمة الموردين (نفس الاستلام)
create trigger purchase_orders_supplier_option before insert or update of supplier_name on public.purchase_orders
  for each row execute function private.fill_raw_supplier_option();

create table public.purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.purchase_orders (id),
  material_id uuid not null references public.raw_materials (id),
  qty_base numeric(12, 3) not null check (qty_base > 0 and qty_base <= 100000),
  entered_unit_id uuid references public.raw_material_units (id),
  entered_qty numeric(12, 3) not null check (entered_qty > 0),
  request_line_id uuid references public.purchase_request_lines (id),
  unique (order_id, material_id)
);

create index purchase_order_lines_request_idx on public.purchase_order_lines (request_line_id)
  where request_line_id is not null;

-- الاستلام على الأمر
alter table public.raw_movements add column purchase_order_line_id uuid references public.purchase_order_lines (id);
create index raw_movements_purchase_line_idx on public.raw_movements (purchase_order_line_id)
  where purchase_order_line_id is not null;

alter table public.purchase_requests enable row level security;
alter table public.purchase_request_lines enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_lines enable row level security;

create policy "purchasing and factory read purchase requests" on public.purchase_requests
  for select to authenticated using ((select private.can_see_purchasing()));
create policy "purchasing and factory read purchase request lines" on public.purchase_request_lines
  for select to authenticated using (exists (select 1 from public.purchase_requests r where r.id = request_id));
create policy "purchasing and factory read purchase orders" on public.purchase_orders
  for select to authenticated using ((select private.can_see_purchasing()));
create policy "purchasing and factory read purchase order lines" on public.purchase_order_lines
  for select to authenticated using (exists (select 1 from public.purchase_orders o where o.id = order_id));

-- ─── الحالة بتمشي لحالها ─────────────────────────────────────────────
-- طلب المستودع: كل أسطره عليها أمر (مش مسودة ولا ملغي) = ordered، بعضها = partly_ordered.
create function private.settle_purchase_request(p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.purchase_requests;
  total int;
  covered int;
begin
  select * into req from public.purchase_requests r where r.id = p_request for update;
  if req.id is null or req.status not in ('sent', 'seen', 'ordered', 'partly_ordered') then
    return;
  end if;
  select count(*),
         count(*) filter (where exists (
           select 1 from public.purchase_order_lines pol
           join public.purchase_orders po on po.id = pol.order_id
           where pol.request_line_id = l.id and po.status not in ('draft', 'cancelled')
         ))
  into total, covered
  from public.purchase_request_lines l where l.request_id = req.id;

  update public.purchase_requests set status = case
      when covered = 0 then case when req.seen_at is null then 'sent' else 'seen' end
      when covered = total then 'ordered'
      else 'partly_ordered'
    end
  where id = req.id;
end;
$$;

-- الأمر: وصل كله = received، وصل شي = partly_received، ولا شي = sent
create function private.settle_purchase_order(p_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  po public.purchase_orders;
  any_received boolean;
  all_done boolean;
begin
  select * into po from public.purchase_orders o where o.id = p_order for update;
  if po.id is null or po.status not in ('sent', 'partly_received') then
    return;
  end if;
  with got as (
    select l.qty_base,
           coalesce((select sum(m.qty_base) from public.raw_movements m where m.purchase_order_line_id = l.id), 0) as received
    from public.purchase_order_lines l where l.order_id = po.id
  )
  select bool_or(received > 0), bool_and(received >= qty_base) into any_received, all_done from got;

  update public.purchase_orders set status = case
      when coalesce(all_done, false) then 'received'
      when coalesce(any_received, false) then 'partly_received'
      else 'sent'
    end,
    updated_at = now()
  where id = po.id;
end;
$$;

-- الطلبات المربوطة بأمر
create function private.settle_requests_of_order(p_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req uuid;
begin
  for req in
    select distinct rl.request_id
    from public.purchase_order_lines l
    join public.purchase_request_lines rl on rl.id = l.request_line_id
    where l.order_id = p_order
  loop
    perform private.settle_purchase_request(req);
  end loop;
end;
$$;

revoke execute on function
  private.settle_purchase_request(uuid),
  private.settle_purchase_order(uuid),
  private.settle_requests_of_order(uuid)
from public, anon, authenticated;

-- ─── أمين المستودع بيطلب شراء ────────────────────────────────────────
-- p_lines: [{ "material_id", "unit_id" (أو null = الوحدة الأساسية), "qty", "urgent", "note" }]
create function public.create_purchase_request(p_lines jsonb, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  factory uuid := private.raw_staff_factory();
  request uuid;
  e jsonb;
  material uuid;
  unit uuid;
  qty numeric;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'a purchase request needs at least one material' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(p_lines) > 100 then
    raise exception 'too many lines' using errcode = 'check_violation';
  end if;

  insert into public.purchase_requests (location_id, requested_by, note)
  values (factory, (select auth.uid()), nullif(trim(p_note), ''))
  returning id into request;

  for e in select * from jsonb_array_elements(p_lines) loop
    material := (e ->> 'material_id')::uuid;
    unit := nullif(e ->> 'unit_id', '')::uuid;
    qty := (e ->> 'qty')::numeric;
    if qty is null or qty <= 0 then
      raise exception 'the quantity must be positive' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from public.raw_materials m where m.id = material and m.is_active) then
      raise exception 'material not found' using errcode = 'check_violation';
    end if;
    insert into public.purchase_request_lines (
      request_id, material_id, qty_base, entered_unit_id, entered_qty, urgent, stock_at_request, note
    )
    values (
      request, material, private.raw_to_base(material, unit, qty), unit, qty,
      coalesce((e ->> 'urgent')::boolean, false),
      (select coalesce(sum(m.qty_base), 0) from public.raw_movements m
       where m.material_id = material and m.location_id = factory),
      nullif(trim(e ->> 'note'), '')
    );
  end loop;
  return request;
end;
$$;

-- اللي طلب (أو مستودع نفس الموقع، أو الأدمن)، قبل ما ينعمل عليه أمر
create function public.cancel_purchase_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.purchase_requests;
begin
  select * into req from public.purchase_requests r where r.id = p_request_id for update;
  if req.id is null or req.status not in ('sent', 'seen') then
    raise exception 'the request is not waiting' using errcode = 'check_violation', hint = 'not_waiting';
  end if;
  if not (
    private.is_admin()
    or (private.has_role('storekeeper') and private.my_location_id() = req.location_id)
  ) then
    raise exception 'you cannot cancel this request' using errcode = 'insufficient_privilege';
  end if;
  update public.purchase_requests
  set status = 'cancelled', decided_by = (select auth.uid()), decided_at = now()
  where id = req.id;
end;
$$;

create function public.mark_purchase_request_seen(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_purchasing() then
    raise exception 'only purchasing handles purchase requests' using errcode = 'insufficient_privilege';
  end if;
  update public.purchase_requests
  set status = 'seen', seen_by = (select auth.uid()), seen_at = now()
  where id = p_request_id and status = 'sent';
end;
$$;

create function public.decline_purchase_request(p_request_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.purchase_requests;
begin
  if not private.is_purchasing() then
    raise exception 'only purchasing handles purchase requests' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'a reason is required' using errcode = 'check_violation', hint = 'reason_required';
  end if;
  select * into req from public.purchase_requests r where r.id = p_request_id for update;
  if req.id is null or req.status not in ('sent', 'seen') then
    raise exception 'the request is not waiting' using errcode = 'check_violation', hint = 'not_waiting';
  end if;
  update public.purchase_requests
  set status = 'declined', decided_by = (select auth.uid()), decided_at = now(), decision_note = trim(p_note),
      seen_by = coalesce(seen_by, (select auth.uid())), seen_at = coalesce(seen_at, now())
  where id = req.id;
end;
$$;

-- ─── أمر الشراء ─────────────────────────────────────────────────────
-- مسودة جديدة (p_id = null) أو تعديل مسودة. الأسطر بتنكتب من جديد (المسودة ما عليها استلام).
-- p_lines: [{ "material_id", "unit_id", "qty", "request_line_id" (اختياري) }]
create function public.save_purchase_order(
  p_id uuid,
  p_supplier_name text,
  p_expected_on date,
  p_lines jsonb,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  po public.purchase_orders;
  v_order uuid;
  e jsonb;
  material uuid;
  unit uuid;
  qty numeric;
  req_line uuid;
begin
  if not private.is_purchasing() then
    raise exception 'only purchasing makes purchase orders' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_supplier_name, ''))) = 0 then
    raise exception 'choose the supplier' using errcode = 'check_violation', hint = 'supplier_required';
  end if;
  if p_expected_on is not null and (p_expected_on < public.amman_today() - 1 or p_expected_on > public.amman_today() + 180) then
    raise exception 'the expected date is not valid' using errcode = 'check_violation', hint = 'bad_date';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'a purchase order needs at least one material' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(p_lines) > 100 then
    raise exception 'too many lines' using errcode = 'check_violation';
  end if;

  if p_id is null then
    insert into public.purchase_orders (supplier_name, location_id, expected_on, note, created_by)
    values (trim(p_supplier_name), private.factory_location(), p_expected_on, nullif(trim(p_note), ''), caller)
    returning id into v_order;
  else
    select * into po from public.purchase_orders o where o.id = p_id for update;
    if po.id is null or po.status <> 'draft' then
      raise exception 'only a draft can be edited' using errcode = 'check_violation', hint = 'not_draft';
    end if;
    v_order := po.id;
    update public.purchase_orders
    set supplier_name = trim(p_supplier_name), supplier_option_id = null, expected_on = p_expected_on,
        note = nullif(trim(p_note), ''), updated_at = now()
    where id = v_order;
    delete from public.purchase_order_lines where purchase_order_lines.order_id = po.id;
  end if;

  for e in select * from jsonb_array_elements(p_lines) loop
    material := (e ->> 'material_id')::uuid;
    unit := nullif(e ->> 'unit_id', '')::uuid;
    qty := (e ->> 'qty')::numeric;
    req_line := nullif(e ->> 'request_line_id', '')::uuid;
    if qty is null or qty <= 0 then
      raise exception 'the quantity must be positive' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from public.raw_materials m where m.id = material and m.is_active) then
      raise exception 'material not found' using errcode = 'check_violation';
    end if;
    if req_line is not null and not exists (
      select 1 from public.purchase_request_lines rl
      join public.purchase_requests r on r.id = rl.request_id
      where rl.id = req_line and rl.material_id = material
        and r.status in ('sent', 'seen', 'ordered', 'partly_ordered')
    ) then
      raise exception 'the request line does not match' using errcode = 'check_violation';
    end if;
    insert into public.purchase_order_lines (order_id, material_id, qty_base, entered_unit_id, entered_qty, request_line_id)
    values (v_order, material, private.raw_to_base(material, unit, qty), unit, qty, req_line);
  end loop;
  return v_order;
end;
$$;

create function public.send_purchase_order(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  po public.purchase_orders;
begin
  if not private.is_purchasing() then
    raise exception 'only purchasing sends purchase orders' using errcode = 'insufficient_privilege';
  end if;
  select * into po from public.purchase_orders o where o.id = p_id for update;
  if po.id is null or po.status <> 'draft' then
    raise exception 'only a draft can be sent' using errcode = 'check_violation', hint = 'not_draft';
  end if;
  update public.purchase_orders
  set status = 'sent', sent_by = (select auth.uid()), sent_at = now(), updated_at = now()
  where id = po.id;
  -- طلبات المستودع اللي عليها هالأمر صارت "انشافت" و"انعمل عليها أمر"
  update public.purchase_requests r
  set seen_by = (select auth.uid()), seen_at = now()
  where r.seen_at is null and r.id in (
    select rl.request_id from public.purchase_order_lines l
    join public.purchase_request_lines rl on rl.id = l.request_line_id
    where l.order_id = po.id
  );
  perform private.settle_requests_of_order(po.id);
end;
$$;

-- إلغاء قبل ما يوصل منه شي (المسودة بدون سبب)
create function public.cancel_purchase_order(p_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  po public.purchase_orders;
begin
  if not private.is_purchasing() then
    raise exception 'only purchasing cancels purchase orders' using errcode = 'insufficient_privilege';
  end if;
  select * into po from public.purchase_orders o where o.id = p_id for update;
  if po.id is null or po.status not in ('draft', 'sent') then
    raise exception 'the order cannot be cancelled' using errcode = 'check_violation', hint = 'not_cancellable';
  end if;
  if po.status = 'sent' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'a reason is required' using errcode = 'check_violation', hint = 'reason_required';
  end if;
  if exists (
    select 1 from public.raw_movements m
    join public.purchase_order_lines l on l.id = m.purchase_order_line_id
    where l.order_id = po.id
  ) then
    raise exception 'something was already received on this order' using errcode = 'check_violation',
      hint = 'not_cancellable';
  end if;
  update public.purchase_orders
  set status = 'cancelled', closed_by = (select auth.uid()), closed_at = now(),
      closed_reason = nullif(trim(p_reason), ''), updated_at = now()
  where id = po.id;
  perform private.settle_requests_of_order(po.id);
end;
$$;

-- تسكير الباقي (مثلاً "المورد ما عنده")
create function public.close_purchase_order(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  po public.purchase_orders;
begin
  if not private.is_purchasing() then
    raise exception 'only purchasing closes purchase orders' using errcode = 'insufficient_privilege';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'a reason is required' using errcode = 'check_violation', hint = 'reason_required';
  end if;
  select * into po from public.purchase_orders o where o.id = p_id for update;
  if po.id is null or po.status not in ('sent', 'partly_received') then
    raise exception 'the order is not open' using errcode = 'check_violation', hint = 'order_not_open';
  end if;
  update public.purchase_orders
  set status = 'closed', closed_by = (select auth.uid()), closed_at = now(), closed_reason = trim(p_reason),
      updated_at = now()
  where id = po.id;
end;
$$;

-- ─── الاستلام على أمر ───────────────────────────────────────────────
-- القديمة (بدون أمر) بتنسمّى وبتتسكّر: نفس الاسم مع باراميترات زيادة بيلخبط PostgREST.
alter function public.record_raw_receipt(jsonb, text, text) rename to record_raw_receipt_before_po;
revoke execute on function public.record_raw_receipt_before_po(jsonb, text, text) from public, anon, authenticated;

-- p_lines: [{ "material_id", "unit_id", "qty", "po_line_id" (اختياري) }]. مع أمر: المادة اللي بالأمر
-- بتنربط بسطرها لحالها. أكثر من المطلوب بيرفض (hint more_than_ordered) لحد ما ينبعت p_confirm_over.
create function public.record_raw_receipt(
  p_lines jsonb,
  p_supplier_name text default null,
  p_invoice_photo_path text default null,
  p_purchase_order_id uuid default null,
  p_confirm_over boolean default false
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  factory uuid := private.raw_staff_factory();
  po public.purchase_orders;
  supplier text := nullif(trim(p_supplier_name), '');
  e jsonb;
  material uuid;
  unit uuid;
  qty numeric;
  base numeric;
  po_line public.purchase_order_lines;
  received numeric;
  n int := 0;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'add at least one material' using errcode = 'check_violation';
  end if;
  if p_purchase_order_id is not null then
    select * into po from public.purchase_orders o where o.id = p_purchase_order_id for update;
    if po.id is null or po.status not in ('sent', 'partly_received') or po.location_id <> factory then
      raise exception 'the purchase order is not open' using errcode = 'check_violation', hint = 'order_not_open';
    end if;
    supplier := coalesce(supplier, po.supplier_name);
  end if;

  for e in select * from jsonb_array_elements(p_lines) loop
    material := (e ->> 'material_id')::uuid;
    unit := nullif(e ->> 'unit_id', '')::uuid;
    qty := (e ->> 'qty')::numeric;
    po_line := null;
    if qty is null or qty <= 0 then
      raise exception 'the quantity must be positive' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from public.raw_materials m where m.id = material and m.is_active) then
      raise exception 'material not found' using errcode = 'check_violation';
    end if;
    base := private.raw_to_base(material, unit, qty);

    if po.id is not null then
      select * into po_line from public.purchase_order_lines l
      where l.order_id = po.id and l.material_id = material
        and (nullif(e ->> 'po_line_id', '') is null or l.id = (e ->> 'po_line_id')::uuid);
    elsif nullif(e ->> 'po_line_id', '') is not null then
      raise exception 'the purchase order is missing' using errcode = 'check_violation';
    end if;

    if po_line.id is not null and not coalesce(p_confirm_over, false) then
      select coalesce(sum(m.qty_base), 0) into received
      from public.raw_movements m where m.purchase_order_line_id = po_line.id;
      if received + base > po_line.qty_base then
        raise exception 'more than ordered' using errcode = 'check_violation', hint = 'more_than_ordered';
      end if;
    end if;

    insert into public.raw_movements (
      occurred_at, location_id, material_id, qty_base, movement_type, entered_unit_id, entered_qty,
      supplier_name, invoice_photo_path, purchase_order_line_id, created_by
    )
    values (
      now(), factory, material, base, 'receipt', unit, qty,
      supplier, p_invoice_photo_path, po_line.id, (select auth.uid())
    );
    n := n + 1;
  end loop;

  if po.id is not null then
    perform private.settle_purchase_order(po.id);
  end if;
  return n;
end;
$$;

revoke execute on function
  public.create_purchase_request(jsonb, text),
  public.cancel_purchase_request(uuid),
  public.mark_purchase_request_seen(uuid),
  public.decline_purchase_request(uuid, text),
  public.save_purchase_order(uuid, text, date, jsonb, text),
  public.send_purchase_order(uuid),
  public.cancel_purchase_order(uuid, text),
  public.close_purchase_order(uuid, text),
  public.record_raw_receipt(jsonb, text, text, uuid, boolean)
from public, anon;
grant execute on function
  public.create_purchase_request(jsonb, text),
  public.cancel_purchase_request(uuid),
  public.mark_purchase_request_seen(uuid),
  public.decline_purchase_request(uuid, text),
  public.save_purchase_order(uuid, text, date, jsonb, text),
  public.send_purchase_order(uuid),
  public.cancel_purchase_order(uuid, text),
  public.close_purchase_order(uuid, text),
  public.record_raw_receipt(jsonb, text, text, uuid, boolean)
to authenticated;

-- ─── القراءة ─────────────────────────────────────────────────────────
-- كل مادة: الموجود والحد ومعدل الصرف، وبالطريق (أوامر مفتوحة ناقص المستلم)، والمطلوب من المستودع
-- (طلبات مفتوحة ما عليها أمر)، وآخر مورد وآخر استلام (90 يوم). security invoker: نفس RLS.
create view public.v_purchase_materials with (security_invoker = true) as
with received as (
  select m.purchase_order_line_id as line_id, sum(m.qty_base) as qty
  from public.raw_movements m
  where m.purchase_order_line_id is not null
  group by m.purchase_order_line_id
),
on_the_way as (
  select l.material_id, sum(greatest(l.qty_base - coalesce(r.qty, 0), 0)) as qty
  from public.purchase_order_lines l
  join public.purchase_orders o on o.id = l.order_id and o.status in ('sent', 'partly_received')
  left join received r on r.line_id = l.id
  group by l.material_id
),
requested as (
  select l.material_id, sum(l.qty_base) as qty, bool_or(l.urgent) as urgent
  from public.purchase_request_lines l
  join public.purchase_requests q on q.id = l.request_id and q.status in ('sent', 'seen', 'partly_ordered')
  where not exists (
    select 1 from public.purchase_order_lines pol
    join public.purchase_orders po on po.id = pol.order_id and po.status not in ('draft', 'cancelled')
    where pol.request_line_id = l.id
  )
  group by l.material_id
),
last_receipt as (
  select distinct on (m.material_id) m.material_id, m.supplier_name, m.occurred_at
  from public.raw_movements m
  where m.movement_type = 'receipt' and m.occurred_at >= now() - interval '90 days'
  order by m.material_id, m.occurred_at desc
)
select
  s.material_id,
  rm.code,
  rm.name,
  rm.base_unit,
  rm.sort_order,
  rm.category_id,
  s.qty_base,
  s.min_qty,
  s.avg_daily_issue,
  s.days_left,
  s.below_min,
  coalesce(w.qty, 0) as on_the_way,
  coalesce(q.qty, 0) as requested,
  coalesce(q.urgent, false) as requested_urgent,
  lr.supplier_name as last_supplier,
  lr.occurred_at as last_received_at
from public.v_raw_stock s
join public.raw_materials rm on rm.id = s.material_id
left join on_the_way w on w.material_id = s.material_id
left join requested q on q.material_id = s.material_id
left join last_receipt lr on lr.material_id = s.material_id
where s.location_id is null or s.location_id = (select private.factory_location());

revoke all on public.v_purchase_materials from anon;
grant select on public.v_purchase_materials to authenticated;

-- أرقام رئيسية المشتريات برحلة وحدة
create function public.purchasing_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'shortages', (
      select count(*) from public.v_purchase_materials m
      where m.below_min or (m.days_left is not null and m.days_left <= 3)
    ),
    'newRequests', (select count(*) from public.purchase_requests r where r.status = 'sent'),
    'urgentRequests', (
      select count(*) from public.purchase_requests r
      where r.status = 'sent'
        and exists (select 1 from public.purchase_request_lines l where l.request_id = r.id and l.urgent)
    ),
    'openOrders', (select count(*) from public.purchase_orders o where o.status in ('sent', 'partly_received')),
    'lateOrders', (
      select count(*) from public.purchase_orders o
      where o.status in ('sent', 'partly_received') and o.expected_on < public.amman_today()
    ),
    'drafts', (select count(*) from public.purchase_orders o where o.status = 'draft'),
    'unread', (select count(*) from public.notifications n where n.read_at is null)
  )
$$;

revoke execute on function public.purchasing_summary() from public, anon;
grant execute on function public.purchasing_summary() to authenticated;

-- ─── رئيسية المصنع ───────────────────────────────────────────────────
-- نفس home_summary (20261207100200) مع رقمين للمشتريات بالمصنع، بدون استعلام زيادة من التطبيق.
create or replace function public.home_summary(p_location uuid, p_roles text[])
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  kind text;
  s record;
  result jsonb;
  store record;
begin
  select l.kind::text into kind from public.locations l where l.id = p_location;
  select a.feature_tasks, a.preview_mode, a.feature_request_mark_out, a.returns_enabled
  into s from public.app_settings a limit 1;

  result := jsonb_build_object(
    'features', jsonb_build_object(
      'tasks', coalesce(s.feature_tasks, false),
      'previewMode', coalesce(s.preview_mode, true),
      'requestMarkOut', coalesce(s.feature_request_mark_out, false)
    ),
    'unread', (select count(*) from public.notifications n where n.read_at is null),
    'monthly', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'scope', m.scope, 'time_of_day', m.time_of_day, 'done', m.done,
        'every_day', m.every_day, 'location_kind', l.kind, 'location_name', l.name
      ) order by m.time_of_day)
      from public.v_monthly_counts_today m
      join public.locations l on l.id = m.location_id
    ), '[]'::jsonb)
  );

  if p_location is not null and p_roles && array['branch_staff', 'storekeeper'] then
    result := result || jsonb_build_object('slot', (
      select jsonb_build_object('time_of_day', v.time_of_day, 'slot_at', v.slot_at, 'status', v.status)
      from public.v_count_slots_today v
      where v.location_id = p_location and v.status in ('due', 'late')
      order by v.slot_at desc
      limit 1
    ));
  end if;

  if coalesce(s.feature_tasks, false) and p_location is not null then
    result := result || jsonb_build_object('tasks', (
      select jsonb_build_object(
        'total', count(*),
        'done', count(*) filter (where t.status = 'done'),
        'late', count(*) filter (where t.status = 'late')
      )
      from public.v_tasks_today t
      where t.location_id = p_location and t.role::text = any (p_roles)
    ));
  end if;

  if kind = 'branch' then
    result := result || jsonb_build_object('branch', jsonb_build_object(
      'incoming', (
        select count(*) from public.dispatches d
        where d.to_location_id = p_location and d.status = 'in_transit'
      ),
      'nearExpiry', coalesce((
        select jsonb_agg(p.name_en order by p.sort_order, p.name_en)
        from public.v_branch_stock_age a
        join public.v_products p on p.id = a.product_id
        where a.location_id = p_location and a.near_expiry
      ), '[]'::jsonb),
      'belowMin', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', p.name_en, 'qty', b.qty_pieces, 'min', b.min_pieces, 'piecesPerCake', p.effective_pieces_per_cake
        ) order by p.sort_order, p.name_en)
        from public.v_below_min b
        join public.v_products p on p.id = b.product_id
        where b.location_id = p_location
      ), '[]'::jsonb)
    ));
  elsif kind = 'factory' then
    result := result || jsonb_build_object('factory', jsonb_build_object(
      'pendingRequests', (
        select count(*) from public.stock_requests r
        where r.supplying_location_id = p_location and r.status in ('sent', 'partial')
      ),
      'lastDay', coalesce((
        select jsonb_agg(jsonb_build_object(
          'productName', p.name_en, 'dayNumber', b.day_number, 'productionDate', b.production_date,
          'shelfLifeDays', coalesce(b.shelf_life_days, 7), 'frozen', coalesce(b.is_frozen, false),
          'qty', b.qty_pieces, 'piecesPerCake', p.effective_pieces_per_cake
        ) order by b.production_date, p.sort_order, p.name_en)
        from public.v_factory_batches b
        join public.v_products p on p.id = b.product_id
        where b.location_id = p_location and b.is_last_day and b.qty_pieces > 0
      ), '[]'::jsonb),
      -- أوامر شراء جاية اليوم (أو فات يومها) وطلبات الشراء اللي لسا ما انرد عليها
      'purchaseArriving', (
        select count(*) from public.purchase_orders o
        where o.location_id = p_location and o.status in ('sent', 'partly_received')
          and o.expected_on <= public.amman_today()
      ),
      'purchaseRequestsOpen', (
        select count(*) from public.purchase_requests r
        where r.location_id = p_location and r.status in ('sent', 'seen')
      ),
      'returnsEnabled', coalesce(s.returns_enabled, false),
      'openReturns', case when coalesce(s.returns_enabled, false) then (
        select count(*)
        from public.v_stock_by_product v
        join public.locations bin on bin.id = v.location_id
        where bin.kind = 'returns_bin' and bin.parent_location_id = p_location and v.qty_pieces > 0
      ) else 0 end,
      'rawBelowMin', coalesce((
        select jsonb_agg(rm.name order by rm.sort_order, rm.name)
        from public.v_raw_stock r
        join public.raw_materials rm on rm.id = r.material_id
        where r.below_min
      ), '[]'::jsonb),
      'belowMin', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', p.name_en, 'qty', b.qty_pieces, 'min', b.min_pieces, 'piecesPerCake', p.effective_pieces_per_cake
        ) order by p.sort_order, p.name_en)
        from public.v_below_min b
        join public.v_products p on p.id = b.product_id
        where b.location_id = p_location
      ), '[]'::jsonb)
    ));
  end if;

  if 'packaging_keeper' = any (p_roles) then
    select l.id, l.name into store
    from public.locations l
    where l.kind = 'packaging' and l.is_active
    order by l.sort_order, l.name
    limit 1;
    if store.id is not null then
      result := result || jsonb_build_object('packaging', jsonb_build_object(
        'storeName', store.name,
        'pending', (
          select count(*) from public.stock_requests r
          where r.supplying_location_id = store.id and r.status in ('sent', 'partial')
        )
      ));
    end if;
  end if;

  return result;
end;
$$;

