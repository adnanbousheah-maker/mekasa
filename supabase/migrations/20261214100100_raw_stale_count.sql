-- 14 ديسمبر 2026 (خطة المراجعة 1.5): جرد مواد بدأ قبل آخر جرد مواد مؤكد بالموقع بينرفض،
-- متل جرد الكيك (20261104100100). شاشة الجرد بتضل مفتوحة من الصبح (مع المسودة)، فلو حدا ثاني جرد
-- بالنص كان الفرق بينحسب مرتين. record_raw_count ماسكة قفل الموقع، فالفحص صح حتى مع جردين بنفس اللحظة.

create function private.reject_stale_raw_count()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.raw_counts c
    where c.location_id = new.location_id and c.id <> new.id and c.status = 'confirmed'
      and c.started_at > new.started_at
  ) then
    raise exception 'a newer raw count was already confirmed here' using errcode = 'check_violation', hint = 'stale_count';
  end if;
  return new;
end;
$$;

create trigger raw_counts_not_stale after insert on public.raw_counts
  for each row execute function private.reject_stale_raw_count();
