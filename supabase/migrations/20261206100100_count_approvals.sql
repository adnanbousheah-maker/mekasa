-- 6 ديسمبر 2026: الأدمن بيعتمد فرق الجرد (الأرقام المستحيلة) بعد ما يتأكد إنه حقيقي.
-- الاعتماد ما بيغيّر الستوك (الجرد عمل الحركة أصلاً)، بس بيشيل التنبيه من "لازم تتصرف"
-- وبيسجّل مين اعتمد وإيمتى. مرة وحدة لكل جرد، وما بينمسح.

-- بدون foreign key على stock_counts: دوال التصفير (it_reset_operations بـ truncate،
-- و it_reset_location_counts) بتمسح الجرودات، والاعتماد اللي بيضل لجرد انمسح ما بيبين لحدا (الـ policy).
create table public.count_approvals (
  count_id uuid primary key,
  approved_by uuid not null references public.staff (id),
  approved_at timestamptz not null default now(),
  note text check (note is null or length(trim(note)) between 1 and 300)
);

alter table public.count_approvals enable row level security;

create policy "managers read count approvals" on public.count_approvals
  for select to authenticated using (
    (select private.is_active_staff())
    and exists (
      select 1 from public.stock_counts c
      where c.id = count_id
        and c.location_id = any ((select private.visible_location_ids())::uuid[])
    )
  );

revoke all on public.count_approvals from anon;
revoke insert, update, delete, truncate, references, trigger on public.count_approvals from authenticated;

create trigger count_approvals_immutable before update or delete on public.count_approvals
  for each row execute function private.forbid_modification();
create trigger count_approvals_no_truncate before truncate on public.count_approvals
  for each statement execute function private.forbid_modification();

create function public.admin_approve_count(p_count_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'only an admin can approve a count' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.stock_counts c where c.id = p_count_id and c.status = 'confirmed') then
    raise exception 'only a confirmed count can be approved' using errcode = 'check_violation';
  end if;
  insert into public.count_approvals (count_id, approved_by, note)
  values (p_count_id, (select auth.uid()), nullif(trim(p_note), ''))
  on conflict (count_id) do nothing;
end;
$$;

revoke execute on function public.admin_approve_count(uuid, text) from public, anon;
grant execute on function public.admin_approve_count(uuid, text) to authenticated;
