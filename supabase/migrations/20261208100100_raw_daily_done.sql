-- جرد المواد اليومي: أي جرد مواد مؤكد كامل بيوم الجرد بيحسب الموعد "انعمل"،
-- مهما كانت ساعته. قبل كان لازم يبلش قبل الموعد بـ 3 ساعات أو بعده، فجرد
-- الساعة 1 الظهر ما كان يغطّي موعد 8 المسا وكان يطلع إشعار "متأخر" بالغلط.
-- جرد الكيك (آخر الشهر) ضل على نفس المهلة.
CREATE OR REPLACE FUNCTION private.monthly_count_done(p_location_id uuid, p_scope text, p_day date, p_slot_at timestamp with time zone)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when p_scope = 'raw' then
      exists (
        select 1 from public.raw_counts c
        where c.location_id = p_location_id and c.business_date = p_day and c.status = 'confirmed')
      and not exists (
        select 1 from public.raw_materials m
        where m.is_active and not exists (
          select 1 from public.raw_count_lines l
          join public.raw_counts c on c.id = l.count_id
          where l.material_id = m.id and c.location_id = p_location_id and c.business_date = p_day
            and c.status = 'confirmed'))
    else exists (
      select 1 from public.stock_counts c
      where c.location_id = p_location_id and c.business_date = p_day and c.status = 'confirmed'
        and c.scope = 'stock' and c.started_at >= p_slot_at - interval '3 hours')
      and (
        (select l.kind from public.locations l where l.id = p_location_id) not in ('branch', 'factory')
        or not exists (select 1 from public.products p where p.kind = 'sauce' and p.is_active)
        or exists (
          select 1 from public.stock_counts c
          where c.location_id = p_location_id and c.business_date = p_day and c.status = 'confirmed'
            and c.scope = 'sauce' and c.started_at >= p_slot_at - interval '3 hours'))
  end
$function$;
