-- 6 ديسمبر 2026: الحروف. الفرع بيختار حروف (A–Z) مع طلبه من المصنع، بدون كمية ولا جرد ولا ستوك،
-- والمصنع بيشوفها وبيبعتها مع الطلبية.
-- الحروف عمود بالطلب نفسه (مرتبة وبدون تكرار)، وبتنحط وقت إنشاء الطلب بس (متل الملاحظة).

alter table public.stock_requests
  add column letters text check (letters ~ '^[A-Z]{1,26}$');

-- الحروف ما بتتغير بعد الإرسال (التعديل = طلب جديد)
create or replace function private.guard_request_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.requesting_location_id, new.supplying_location_id, new.requested_by, new.requested_at, new.note, new.letters)
     is distinct from
     (old.requesting_location_id, old.supplying_location_id, old.requested_by, old.requested_at, old.note, old.letters)
  then
    raise exception 'only the status and approval of a request can change' using errcode = 'restrict_violation';
  end if;

  if old.approved_at is not null
     and (new.approved_by, new.approved_at) is distinct from (old.approved_by, old.approved_at) then
    raise exception 'an approval cannot be changed' using errcode = 'restrict_violation';
  end if;

  if new.status is distinct from old.status and not (
       (old.status = 'pending_approval' and new.status in ('sent', 'cancelled'))
    or (old.status = 'sent' and new.status in ('dispatched', 'partial', 'cancelled'))
    or (old.status = 'partial' and new.status in ('dispatched', 'received'))
    or (old.status = 'dispatched' and new.status = 'received')
  ) then
    raise exception 'a request cannot go from % to %', old.status, new.status using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

-- "b a A" → "AB": حروف إنجليزي بس، كبيرة، مرتبة، بدون تكرار، وفاضي = null
create function private.normalize_letters(p_letters text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(string_agg(distinct c, '' order by c), '')
  from regexp_split_to_table(upper(coalesce(p_letters, '')), '') c
  where c ~ '^[A-Z]$'
$$;

revoke execute on function private.normalize_letters(text) from public, anon;
grant execute on function private.normalize_letters(text) to authenticated, service_role;

-- الحروف بتوصل للطلب الجديد من create_request/edit_request عن طريق mekasa.request_letters
-- (الإنشاء بالدوال القديمة، فما بنكرر منطقها). الحروف للطلب من المصنع بس.
create function private.set_request_letters()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  wanted text := nullif(current_setting('mekasa.request_letters', true), '');
begin
  new.letters := coalesce(new.letters, wanted);
  if new.letters is not null
     and (select l.kind from public.locations l where l.id = new.supplying_location_id) <> 'factory' then
    raise exception 'letters are ordered from the factory only' using errcode = 'check_violation', hint = 'letters_factory_only';
  end if;
  return new;
end;
$$;

create trigger stock_requests_letters
before insert on public.stock_requests
for each row execute function private.set_request_letters();

-- الإنشاء: النسخة القديمة بتنحفظ باسم ثاني ومسكّرة (الحذف بيطلب موافقة بالسحابة)
alter function public.create_request(jsonb, text, jsonb) rename to create_request_before_letters;
revoke execute on function public.create_request_before_letters(jsonb, text, jsonb) from public, anon, authenticated;

create function public.create_request(
  p_lines jsonb,
  p_note text default null,
  p_missing jsonb default '[]',
  p_letters text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  request uuid;
begin
  perform set_config('mekasa.request_letters', coalesce(private.normalize_letters(p_letters), ''), true);
  request := public.create_request_before_letters(p_lines, p_note, p_missing);
  perform set_config('mekasa.request_letters', '', true);
  return request;
end;
$$;

revoke execute on function public.create_request(jsonb, text, jsonb, text) from public, anon;
grant execute on function public.create_request(jsonb, text, jsonb, text) to authenticated;

-- التعديل: الحروف بتنكتب من جديد مع الطلب الجديد
alter function public.edit_request(uuid, jsonb, text, jsonb) rename to edit_request_before_letters;
revoke execute on function public.edit_request_before_letters(uuid, jsonb, text, jsonb) from public, anon, authenticated;

create function public.edit_request(
  p_request_id uuid,
  p_lines jsonb,
  p_note text default null,
  p_missing jsonb default '[]',
  p_letters text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  request uuid;
begin
  perform set_config('mekasa.request_letters', coalesce(private.normalize_letters(p_letters), ''), true);
  request := public.edit_request_before_letters(p_request_id, p_lines, p_note, p_missing);
  perform set_config('mekasa.request_letters', '', true);
  return request;
end;
$$;

revoke execute on function public.edit_request(uuid, jsonb, text, jsonb, text) from public, anon;
grant execute on function public.edit_request(uuid, jsonb, text, jsonb, text) to authenticated;
