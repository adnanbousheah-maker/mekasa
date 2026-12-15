-- المرحلة 3.6 (خطة 13 ديسمبر): حركة admin_correction ما كانت بتمر على أي فحص غير إنه
-- correction_audit_id مش فاضي، فأي سطر قديم بسجل التعديلات كان بيكفي.
-- هلا لازم سطر السجل ينكتب بنفس العملية (changed_at = now() = وقت بداية الـ transaction)،
-- يعني كل تصحيح بيتسجّل معه سببه ومين عمله. التصليحات اليدوية بـ session_replication_role
-- ما بتشغّل الـ triggers، فما بتتأثر.

create or replace function private.check_movement_source()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  src_location uuid;
  src_product uuid;
  src_batch uuid;
  src_qty int;          -- null = الكمية مش محددة من المستند (تعديل الجرد هو الفرق)
  src_ready boolean := true;
  return_bin uuid;
  return_parent uuid;
  return_pieces int;
  return_batch uuid;
begin
  case new.movement_type
    when 'opening_balance', 'count_adjustment' then
      select c.location_id, l.product_id, l.batch_id, c.status = 'confirmed'
        into src_location, src_product, src_batch, src_ready
      from public.stock_count_lines l
      join public.stock_counts c on c.id = l.count_id
      where l.id = new.count_line_id;

    when 'waste' then
      select w.location_id, w.product_id, w.batch_id, -w.qty_pieces
        into src_location, src_product, src_batch, src_qty
      from public.waste_records w
      where w.id = new.waste_record_id;

    when 'production' then
      select e.location_id, l.product_id, l.batch_id, l.qty_pieces
        into src_location, src_product, src_batch, src_qty
      from public.production_lines l
      join public.production_entries e on e.id = l.entry_id
      where l.id = new.production_line_id;

    when 'dispatch_out' then
      select d.from_location_id, l.product_id, -l.qty_pieces
        into src_location, src_product, src_qty
      from public.dispatch_lines l
      join public.dispatches d on d.id = l.dispatch_id
      where l.id = new.dispatch_line_id;
      -- من المصنع: كل حركة دفعة وحدة من توزيع السطر على الدفعات
      if new.batch_id is not null then
        select b.batch_id, -b.qty_pieces into src_batch, src_qty
        from public.dispatch_line_batches b
        where b.dispatch_line_id = new.dispatch_line_id and b.batch_id = new.batch_id;
      end if;

    when 'receipt_in' then
      select r.location_id, dl.product_id, rl.qty_pieces
        into src_location, src_product, src_qty
      from public.receipt_lines rl
      join public.receipts r on r.id = rl.receipt_id
      join public.dispatch_lines dl on dl.id = rl.dispatch_line_id
      where rl.id = new.receipt_line_id;

    when 'return_to_stock' then
      -- حركتين: طالعة من خانة المرتجعات (بدون دفعة)، وداخلة على المصنع الأب (على الدفعة اللي انختارت)
      select dl.product_id, r.location_id, bin.parent_location_id, rd.to_stock_pieces, rd.to_stock_batch_id
        into src_product, return_bin, return_parent, return_pieces, return_batch
      from public.return_dispositions rd
      join public.receipt_lines rl on rl.id = rd.receipt_line_id
      join public.receipts r on r.id = rl.receipt_id
      join public.locations bin on bin.id = r.location_id
      join public.dispatch_lines dl on dl.id = rl.dispatch_line_id
      where rd.id = new.return_disposition_id;

      if new.location_id = return_bin then
        src_location := return_bin;
        src_qty := -return_pieces;
      elsif new.location_id = return_parent then
        src_location := return_parent;
        src_batch := return_batch;
        src_qty := return_pieces;
      end if;

    when 'admin_correction' then
      if not exists (
        select 1 from public.audit_log a
        where a.id = new.correction_audit_id and a.changed_at = now()
      ) then
        raise exception 'admin_correction needs an audit row from the same transaction'
          using errcode = 'check_violation';
      end if;
      return new;
  end case;

  if not src_ready then
    raise exception 'stock moves only after the count is confirmed' using errcode = 'check_violation';
  end if;

  if new.location_id is distinct from src_location
     or new.product_id is distinct from src_product
     or new.batch_id is distinct from src_batch
     or (src_qty is not null and new.qty_pieces is distinct from src_qty)
  then
    raise exception '% movement does not match its source document', new.movement_type
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

