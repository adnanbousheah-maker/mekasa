-- 12 ديسمبر 2026: المشتريات أبسط (طلب صاحب المشروع). ما في طلبات شراء ولا موردين ولا مسودات:
-- مسؤول المشتريات بيسجّل شو اشترى (المادة، الكمية، السعر، يوم الشراء)، وأمين المستودع بيستلم عليه
-- بنفس record_raw_receipt. الجداول والدوال القديمة (طلبات الشراء، المسودة والإرسال) بتضل بقاعدة
-- البيانات بدون شاشات.

-- السعر لكل وحدة انكتبت (التعبئة أو الوحدة الأساسية)، بالدينار. فاضي للأوامر القديمة.
alter table public.purchase_order_lines
  add column unit_price numeric(12, 3) check (unit_price is null or (unit_price > 0 and unit_price <= 100000));

-- يوم الشراء (اللي كتبه المشتريات)، ووقت التسجيل هو created_at
alter table public.purchase_orders add column bought_on date;

-- p_lines: [{ "material_id", "unit_id" (أو null = الوحدة الأساسية), "qty", "unit_price" }]
create function public.record_purchase(p_lines jsonb, p_bought_on date, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  v_order uuid;
  e jsonb;
  material uuid;
  unit uuid;
  qty numeric;
  price numeric;
begin
  if not private.is_purchasing() then
    raise exception 'only purchasing records purchases' using errcode = 'insufficient_privilege';
  end if;
  if p_bought_on is null or p_bought_on > public.amman_today() or p_bought_on < public.amman_today() - 60 then
    raise exception 'the purchase date is not valid' using errcode = 'check_violation', hint = 'bad_date';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'a purchase needs at least one material' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(p_lines) > 100 then
    raise exception 'too many lines' using errcode = 'check_violation';
  end if;

  insert into public.purchase_orders (
    supplier_name, location_id, status, note, bought_on, created_by, sent_by, sent_at
  )
  values (
    'المشتريات', private.factory_location(), 'sent', nullif(trim(p_note), ''), p_bought_on, caller, caller, now()
  )
  returning id into v_order;

  for e in select * from jsonb_array_elements(p_lines) loop
    material := (e ->> 'material_id')::uuid;
    unit := nullif(e ->> 'unit_id', '')::uuid;
    qty := (e ->> 'qty')::numeric;
    price := (e ->> 'unit_price')::numeric;
    if qty is null or qty <= 0 then
      raise exception 'the quantity must be positive' using errcode = 'check_violation';
    end if;
    if price is null or price <= 0 then
      raise exception 'the price is required' using errcode = 'check_violation', hint = 'price_required';
    end if;
    if not exists (select 1 from public.raw_materials m where m.id = material and m.is_active) then
      raise exception 'material not found' using errcode = 'check_violation';
    end if;
    if exists (select 1 from public.purchase_order_lines l where l.order_id = v_order and l.material_id = material) then
      raise exception 'the same material twice' using errcode = 'check_violation', hint = 'duplicate_material';
    end if;
    insert into public.purchase_order_lines (order_id, material_id, qty_base, entered_unit_id, entered_qty, unit_price)
    values (v_order, material, private.raw_to_base(material, unit, qty), unit, qty, price);
  end loop;
  return v_order;
end;
$$;

revoke execute on function public.record_purchase(jsonb, date, text) from public, anon;
grant execute on function public.record_purchase(jsonb, date, text) to authenticated;
