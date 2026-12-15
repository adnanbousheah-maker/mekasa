-- المرحلة 5.4 (خطة 13 ديسمبر): سياسات بتنحسب مرة لكل استعلام مش لكل صف.
-- بدون drop (أداة السحابة بتسأل موافقة على الحذف): alter policy بس.

-- raw_movements: سياستين قراءة (الموقع، والمشتريات) كانوا ينحسبوا الاثنين لكل صف.
-- هلا وحدة فيها الشرطين، والثانية صارت false (ما بتكلف شي).
alter policy "staff read their raw movements" on public.raw_movements
  using (
    location_id = any ((select private.visible_location_ids())::uuid[])
    or (select private.has_role('purchasing'::public.app_role))
  );
alter policy "purchasing reads raw movements" on public.raw_movements
  using (false);

-- الصور: can_use_location_folder كانت دالة لكل ملف (وجوّاها can_see_location). هلا المواقع
-- المسموحة بتنحسب مرة، وكل ملف بيتقارن بأول مجلد باسمه.
alter policy "staff read location photos" on storage.objects
  using (
    bucket_id = any (array['count-photos', 'waste-photos', 'invoices', 'task-photos'])
    and (storage.foldername(name))[1] = any ((select private.visible_location_ids())::text[])
  );
alter policy "staff upload location photos" on storage.objects
  with check (
    bucket_id = any (array['count-photos', 'waste-photos', 'invoices', 'task-photos'])
    and (storage.foldername(name))[1] = any ((select private.visible_location_ids())::text[])
  );
alter policy "active staff read product images" on storage.objects
  using (bucket_id = 'product-images' and (select private.is_active_staff()));
alter policy "admin uploads product images" on storage.objects
  with check (bucket_id = 'product-images' and (select private.is_admin()));
alter policy "admin replaces product images" on storage.objects
  using (bucket_id = 'product-images' and (select private.is_admin()))
  with check (bucket_id = 'product-images' and (select private.is_admin()));
