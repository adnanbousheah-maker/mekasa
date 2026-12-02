-- 2 ديسمبر: الفروع بتطلب مواد خام من المصنع (مثلاً كاكاو هولندي بالكيلو).
-- الأدمن بيحدد شو المواد اللي بتنطلب (raw_materials.branch_orderable). الفرع بيطلب بالوحدة الأساسية،
-- وأمين المستودع (أو مسؤول المصنع) بيطلّع، والطلّعة بتنخصم من ستوك المواد بالمصنع كحركة صرف
-- (issue) مربوطة بسطر الطلب، فبتدخل بمعدل الصرف و"بيكفي كم يوم". الفروع ما بتجرد المواد الخام.

alter table public.raw_materials add column branch_orderable boolean not null default false;

create table public.raw_requests (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.locations (id),
  factory_id uuid not null references public.locations (id),
  status text not null default 'sent' check (status in ('sent', 'dispatched', 'cancelled')),
  note text check (note is null or length(trim(note)) between 1 and 200),
  requested_by uuid not null references public.staff (id),
  requested_at timestamptz not null default now(),
  closed_by uuid references public.staff (id),
  closed_at timestamptz,
  constraint closed_has_time check ((status = 'sent') = (closed_at is null))
);

create index raw_requests_branch_idx on public.raw_requests (branch_id, requested_at desc);
create index raw_requests_open_idx on public.raw_requests (requested_at) where status = 'sent';

create table public.raw_request_lines (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.raw_requests (id),
  material_id uuid not null references public.raw_materials (id),
  qty_base numeric(12, 3) not null check (qty_base > 0 and qty_base <= 10000),
  -- اللي طلع فعلاً (بالوحدة الأساسية)، بيتعبّى لما المصنع يطلّع
  sent_qty_base numeric(12, 3) check (sent_qty_base is null or sent_qty_base >= 0),
  unique (request_id, material_id)
);

alter table public.raw_movements add column raw_request_line_id uuid references public.raw_request_lines (id);
create unique index raw_movements_one_per_request_line_idx
  on public.raw_movements (raw_request_line_id) where raw_request_line_id is not null;

alter table public.raw_requests enable row level security;
alter table public.raw_request_lines enable row level security;

-- الفرع بيشوف طلباته، والمصنع (أمين المستودع ومسؤول المصنع) والأدمن والمدير العام بيشوفوا الكل
create policy "branch and factory read raw requests" on public.raw_requests
  for select to authenticated using (
    (select private.is_active_staff())
    and (
      branch_id = any ((select private.visible_location_ids())::uuid[])
      or (select private.has_role('storekeeper'))
      or (select private.can_read_all())
    )
  );
create policy "branch and factory read raw request lines" on public.raw_request_lines
  for select to authenticated using (
    exists (select 1 from public.raw_requests r where r.id = request_id)
  );

-- ─── الفرع بيطلب ────────────────────────────────────────────────────
create function public.create_raw_request(p_lines jsonb, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  branch public.locations;
  factory uuid;
  request uuid;
  e jsonb;
  material uuid;
  qty numeric;
begin
  select * into branch from public.locations l where l.id = private.my_location_id() and l.is_active;
  if branch.kind is distinct from 'branch' or not private.has_role('branch_staff') then
    raise exception 'raw materials are ordered by branch staff' using errcode = 'insufficient_privilege';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'an order needs at least one line' using errcode = 'check_violation';
  end if;
  select l.id into factory from public.locations l where l.kind = 'factory' and l.is_active order by l.created_at limit 1;

  insert into public.raw_requests (branch_id, factory_id, note, requested_by)
  values (branch.id, factory, nullif(trim(p_note), ''), caller)
  returning id into request;

  for e in select * from jsonb_array_elements(p_lines) loop
    material := (e ->> 'material_id')::uuid;
    qty := (e ->> 'qty')::numeric;
    if not exists (
      select 1 from public.raw_materials m where m.id = material and m.is_active and m.branch_orderable
    ) then
      raise exception 'this material is not ordered by branches' using errcode = 'check_violation',
        hint = 'not_orderable';
    end if;
    insert into public.raw_request_lines (request_id, material_id, qty_base) values (request, material, qty);
  end loop;
  return request;
end;
$$;

-- ─── المصنع بيطلّع (الكمية لكل سطر، صفر = ما طلع) ─────────────────────
create function public.dispatch_raw_request(p_request_id uuid, p_lines jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  req public.raw_requests;
  line public.raw_request_lines;
  sent numeric;
begin
  if not (private.has_role('storekeeper') or private.is_admin()) then
    raise exception 'only the factory sends raw materials' using errcode = 'insufficient_privilege';
  end if;
  select * into req from public.raw_requests r where r.id = p_request_id for update;
  if req.id is null or req.status <> 'sent' then
    raise exception 'the order is not waiting' using errcode = 'check_violation';
  end if;
  if not private.is_admin() and private.my_location_id() is distinct from req.factory_id then
    raise exception 'only the factory sends raw materials' using errcode = 'insufficient_privilege';
  end if;

  for line in select * from public.raw_request_lines l where l.request_id = req.id loop
    sent := coalesce(
      (select (x ->> 'sent')::numeric from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) x
       where (x ->> 'line_id')::uuid = line.id),
      line.qty_base
    );
    if sent < 0 or sent > 10000 then
      raise exception 'the quantity is not valid' using errcode = 'check_violation';
    end if;
    update public.raw_request_lines set sent_qty_base = sent where id = line.id;
    if sent > 0 then
      insert into public.raw_movements (
        occurred_at, location_id, material_id, qty_base, movement_type, raw_request_line_id, created_by
      )
      values (now(), req.factory_id, line.material_id, -sent, 'issue', line.id, caller);
    end if;
  end loop;

  update public.raw_requests set status = 'dispatched', closed_by = caller, closed_at = now() where id = req.id;
end;
$$;

-- ─── الإلغاء: الفرع (طلبه) أو الأدمن، قبل ما يطلع ────────────────────
create function public.cancel_raw_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  req public.raw_requests;
begin
  select * into req from public.raw_requests r where r.id = p_request_id for update;
  if req.id is null or req.status <> 'sent' then
    raise exception 'the order is not waiting' using errcode = 'check_violation';
  end if;
  if not (private.is_admin() or (private.has_role('branch_staff') and private.my_location_id() = req.branch_id)) then
    raise exception 'you cannot cancel this order' using errcode = 'insufficient_privilege';
  end if;
  update public.raw_requests set status = 'cancelled', closed_by = caller, closed_at = now() where id = req.id;
end;
$$;

revoke execute on function
  public.create_raw_request(jsonb, text),
  public.dispatch_raw_request(uuid, jsonb),
  public.cancel_raw_request(uuid)
from public, anon;
grant execute on function
  public.create_raw_request(jsonb, text),
  public.dispatch_raw_request(uuid, jsonb),
  public.cancel_raw_request(uuid)
to authenticated;
