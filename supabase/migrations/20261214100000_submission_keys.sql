-- 14 ديسمبر 2026 (خطة المراجعة 1.2): ما في حفظ مرتين.
-- النت بيفصل بعد ما السيرفر حفظ، والموظف بيكبس كمان مرة. كل فورم بيبعت مفتاح (uuid) ثابت لنفس الشاشة،
-- والسيرفر بيحجزه قبل الكتابة: إذا انحفظ قبل بيرجّع نفس النتيجة بدل ما يكتب مرة ثانية.

create table public.submission_keys (
  key uuid primary key,
  staff_id uuid not null references public.staff (id) on delete cascade,
  action text not null check (char_length(action) between 1 and 60),
  status text not null default 'pending' check (status in ('pending', 'done')),
  result jsonb,
  created_at timestamptz not null default now()
);

create index submission_keys_staff_created on public.submission_keys (staff_id, created_at);

alter table public.submission_keys enable row level security;
revoke all on public.submission_keys from anon, authenticated;

-- الموظف بيشوف مفاتيحه بس (الكتابة بالدوال تحت)
create policy submission_keys_own on public.submission_keys
  for select to authenticated
  using (staff_id = (select auth.uid()));
grant select on public.submission_keys to authenticated;

/**
 * بيحجز المفتاح. بيرجّع {"status": "new"} إذا أول مرة، أو {"status": "pending"|"done", "result": ...}
 * إذا انبعت قبل (المعلّق أكثر من 5 دقايق بيرجع new). مفتاح موظف ثاني = خطأ. المفاتيح الأقدم من يومين بتنمسح.
 */
create or replace function public.claim_submission(p_key uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  existing public.submission_keys;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  delete from public.submission_keys
  where staff_id = me and created_at < now() - interval '2 days';

  insert into public.submission_keys (key, staff_id, action)
  values (p_key, me, p_action)
  on conflict (key) do nothing;
  if found then
    return jsonb_build_object('status', 'new');
  end if;

  select * into existing from public.submission_keys where key = p_key for update;
  if existing.staff_id <> me then
    raise exception 'submission key belongs to someone else' using errcode = '42501';
  end if;
  -- حجز معلّق من أكثر من 5 دقايق (السيرفر وقف بنصه): بيرجع للموظف من جديد
  if existing.status = 'pending' and existing.created_at < now() - interval '5 minutes' then
    update public.submission_keys set created_at = now() where key = p_key;
    return jsonb_build_object('status', 'new');
  end if;
  return jsonb_build_object('status', existing.status, 'result', existing.result);
end;
$$;

-- انحفظ: النتيجة بتضل للمرة الجاية بنفس المفتاح
create or replace function public.finish_submission(p_key uuid, p_result jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.submission_keys
  set status = 'done', result = p_result
  where key = p_key and staff_id = auth.uid();
$$;

-- ما انحفظ (خطأ من الدالة): المفتاح بينفك، والموظف بيقدر يصحّح ويبعت كمان مرة
create or replace function public.release_submission(p_key uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.submission_keys
  where key = p_key and staff_id = auth.uid() and status = 'pending';
$$;

revoke execute on function public.claim_submission(uuid, text) from public, anon;
revoke execute on function public.finish_submission(uuid, jsonb) from public, anon;
revoke execute on function public.release_submission(uuid) from public, anon;
grant execute on function public.claim_submission(uuid, text) to authenticated;
grant execute on function public.finish_submission(uuid, jsonb) to authenticated;
grant execute on function public.release_submission(uuid) to authenticated;
