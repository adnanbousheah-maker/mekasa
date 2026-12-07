-- 7 ديسمبر 2026: "وصل الباقي". إخراج وصل ناقص للفرع (طلع 5 ووصل 4)، وبعدين الناقص وصل.
-- قبل: بس الأدمن بيصحّح الاستلام. هلا موظف الفرع بيسجّل اللي وصل بعدين على نفس سطر الاستلام،
-- لحد اللي طلع بالإخراج (مش أكثر)، وخلال 7 أيام من الاستلام.
-- السطر بيتعدّل (القيمة القديمة بسجل التعديلات بسبب ثابت)، وحركة admin_correction بالفرع
-- **وقت ما وصل** (مش وقت الاستلام الأول)، فالجرد اللي صار بالنص ما بيتأثر وما في عكس.

-- الكمية ثابتة إلا من admin_correct_receipt_line أو receive_remainder (علامات من الدوال نفسها)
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
    if not (
      (private.is_admin() and coalesce(current_setting('mekasa.admin_receipt_edit', true), '') = 'on')
      or coalesce(current_setting('mekasa.receive_remainder', true), '') = 'on'
    ) then
      raise exception 'received quantities are read-only' using errcode = 'restrict_violation';
    end if;
    perform private.require_change_reason();
  end if;
  return new;
end;
$$;

create function public.receive_remainder(p_line_id uuid, p_whole_cakes int, p_loose_pieces int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  line public.receipt_lines;
  rec public.receipts;
  loc public.locations;
  dline public.dispatch_lines;
  added int;
  missing int;
  audit_id bigint;
begin
  select * into line from public.receipt_lines rl where rl.id = p_line_id for update;
  if line.id is null then
    raise exception 'receipt line not found' using errcode = 'no_data_found';
  end if;
  select * into rec from public.receipts r where r.id = line.receipt_id;
  select * into loc from public.locations l where l.id = rec.location_id;
  select * into dline from public.dispatch_lines dl where dl.id = line.dispatch_line_id;

  if not (loc.kind = 'branch' and loc.id = private.my_location_id() and private.has_role('branch_staff')) then
    raise exception 'you cannot receive at this location' using errcode = 'insufficient_privilege';
  end if;
  if rec.received_at < now() - interval '7 days' then
    raise exception 'this receipt is too old' using errcode = 'check_violation', hint = 'too_old';
  end if;
  if coalesce(p_whole_cakes, 0) < 0 or coalesce(p_loose_pieces, 0) < 0 then
    raise exception 'quantities cannot be negative' using errcode = 'check_violation';
  end if;
  if line.pieces_per_cake_snapshot is null and coalesce(p_whole_cakes, 0) > 0 then
    raise exception 'this product is counted in pieces' using errcode = 'check_violation';
  end if;

  added := coalesce(p_whole_cakes, 0) * coalesce(line.pieces_per_cake_snapshot, 0) + coalesce(p_loose_pieces, 0);
  missing := dline.qty_pieces - line.qty_pieces;
  if added <= 0 then
    raise exception 'write what arrived' using errcode = 'check_violation';
  end if;
  if added > missing then
    raise exception 'more than what was missing' using errcode = 'check_violation', hint = 'more_than_missing';
  end if;

  perform pg_advisory_xact_lock(hashtext('mekasa:count:' || loc.id::text));
  perform set_config('mekasa.change_reason', 'وصل الباقي بعد الاستلام', true);
  perform set_config('mekasa.receive_remainder', 'on', true);
  update public.receipt_lines
  set whole_cakes = whole_cakes + coalesce(p_whole_cakes, 0),
      loose_pieces = loose_pieces + coalesce(p_loose_pieces, 0),
      -- الفرق تغيّر، فقرار الأدمن القديم عليه ما عاد ينفع
      resolution = null, resolved_by = null, resolved_at = null, resolution_note = null
  where id = line.id;
  perform set_config('mekasa.receive_remainder', 'off', true);

  select a.id into audit_id from public.audit_log a
  where a.table_name = 'receipt_lines' and a.row_id = line.id::text
  order by a.id desc limit 1;

  insert into public.stock_movements (occurred_at, location_id, product_id, qty_pieces, movement_type, correction_audit_id, created_by)
  values (now(), loc.id, dline.product_id, added, 'admin_correction', audit_id, caller);

  return missing - added;
end;
$$;

revoke execute on function public.receive_remainder(uuid, int, int) from public, anon;
grant execute on function public.receive_remainder(uuid, int, int) to authenticated;
