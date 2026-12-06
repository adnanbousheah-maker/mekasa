-- 6 ديسمبر 2026: الأدمن بيصحح كمية سطر استلام (مثلاً الفرع سجّل 0 وهو استلم كيكتين)، بسبب إجباري.
-- السطر بيتعدّل (القيمة الأصلية بسجل التعديلات)، وحركة admin_correction بالفرق بالفرع وقت الاستلام،
-- والعكس على أول جرد بعده بالفرع (متل admin_correct_count_line)، فالستوك الحالي ما بيتغيّر
-- إذا في جرد بعد الاستلام، والاستهلاك بالفترتين بيضل صح. قرار الفرق القديم بينمسح.

-- الكمية ثابتة إلا من admin_correct_receipt_line (علامة mekasa.admin_receipt_edit مع سبب)
create or replace function private.freeze_receipt_quantities()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.receipt_id, new.dispatch_line_id, new.pieces_per_cake_snapshot, new.note, new.damaged_pieces, new.damage_waste_id)
     is distinct from
     (old.receipt_id, old.dispatch_line_id, old.pieces_per_cake_snapshot, old.note, old.damaged_pieces, old.damage_waste_id)
  then
    raise exception 'received quantities are read-only' using errcode = 'restrict_violation';
  end if;
  if (new.whole_cakes, new.loose_pieces) is distinct from (old.whole_cakes, old.loose_pieces) then
    if not (private.is_admin() and current_setting('mekasa.admin_receipt_edit', true) = 'on') then
      raise exception 'received quantities are read-only' using errcode = 'restrict_violation';
    end if;
    perform private.require_change_reason();
  end if;
  return new;
end;
$$;

create function public.admin_correct_receipt_line(
  p_line_id uuid,
  p_whole_cakes int,
  p_loose_pieces int,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  line public.receipt_lines;
  rec public.receipts;
  loc public.locations;
  item uuid;
  item_kind public.product_kind;
  updated public.receipt_lines;
  delta int;
  audit_id bigint;
  next_line uuid;
  next_started timestamptz;
  later_count timestamptz;
begin
  if not private.is_admin() then
    raise exception 'only an admin can correct a receipt' using errcode = 'insufficient_privilege';
  end if;
  if coalesce(p_whole_cakes, 0) < 0 or coalesce(p_loose_pieces, 0) < 0 then
    raise exception 'quantities cannot be negative' using errcode = 'check_violation';
  end if;

  select * into line from public.receipt_lines rl where rl.id = p_line_id for update;
  if line.id is null then
    raise exception 'receipt line not found' using errcode = 'no_data_found';
  end if;
  select * into rec from public.receipts r where r.id = line.receipt_id;
  select * into loc from public.locations l where l.id = rec.location_id;
  select dl.product_id, p.kind into item, item_kind
  from public.dispatch_lines dl join public.products p on p.id = dl.product_id
  where dl.id = line.dispatch_line_id;

  -- المصنع والمرتجعات إلهم دفعات وقرارات، فالتصحيح للفروع والمستودع بس
  if loc.kind not in ('branch', 'packaging') then
    raise exception 'only a receipt at a branch or the warehouse can be corrected' using errcode = 'check_violation', hint = 'not_a_branch';
  end if;
  if line.pieces_per_cake_snapshot is null and coalesce(p_whole_cakes, 0) > 0 then
    raise exception 'this product is counted in pieces' using errcode = 'check_violation';
  end if;

  perform pg_advisory_xact_lock(hashtext('mekasa:count:' || loc.id::text));
  perform set_config('mekasa.change_reason', coalesce(p_reason, ''), true);
  perform private.require_change_reason();

  perform set_config('mekasa.admin_receipt_edit', 'on', true);
  update public.receipt_lines
  set whole_cakes = coalesce(p_whole_cakes, 0), loose_pieces = coalesce(p_loose_pieces, 0),
      resolution = null, resolved_by = null, resolved_at = null, resolution_note = null
  where id = line.id
  returning * into updated;
  perform set_config('mekasa.admin_receipt_edit', 'off', true);

  delta := updated.qty_pieces - line.qty_pieces;
  if delta = 0 then
    return;
  end if;

  select a.id into audit_id from public.audit_log a
  where a.table_name = 'receipt_lines' and a.row_id = line.id::text
  order by a.id desc limit 1;

  insert into public.stock_movements (occurred_at, location_id, product_id, qty_pieces, movement_type, correction_audit_id, created_by)
  values (rec.received_at, loc.id, item, delta, 'admin_correction', audit_id, caller);

  -- العكس على أول جرد بعد الاستلام بيغطّي هالصنف (جرد الكيك أو الصوصات حسب الصنف)
  if not private.kind_allowed_at(loc.id, item_kind) then
    return;
  end if;
  select min(c.started_at) into later_count
  from public.stock_counts c
  where c.location_id = loc.id and c.status = 'confirmed' and c.started_at > rec.received_at
    and c.scope = case when item_kind = 'sauce' then 'sauce' else 'stock' end;
  if later_count is null then
    return;
  end if;

  select l.id, c.started_at into next_line, next_started
  from public.stock_count_lines l
  join public.stock_counts c on c.id = l.count_id
  where c.location_id = loc.id and c.status = 'confirmed' and c.started_at = later_count
    and l.product_id = item and l.batch_id is null
  limit 1;

  if next_line is not null then
    insert into public.stock_movements (
      occurred_at, location_id, product_id, qty_pieces, movement_type, count_line_id, correction_audit_id, created_by
    )
    values (later_count, loc.id, item, -delta, 'count_adjustment', next_line, audit_id, caller);
  else
    insert into public.stock_movements (occurred_at, location_id, product_id, qty_pieces, movement_type, correction_audit_id, created_by)
    values (later_count, loc.id, item, -delta, 'admin_correction', audit_id, caller);
  end if;
end;
$$;

revoke execute on function public.admin_correct_receipt_line(uuid, int, int, text) from public, anon;
grant execute on function public.admin_correct_receipt_line(uuid, int, int, text) to authenticated;
