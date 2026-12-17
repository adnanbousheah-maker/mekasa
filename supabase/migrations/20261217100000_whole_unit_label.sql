-- 17 ديسمبر: اسم الوحدة الكاملة لصنف إله "كيكة" (مثلاً كيك بوبس: البوكس = 36 حبة).
-- فراغ = كيكة. الكمية بقاعدة البيانات لسا بالقطع، والبوكس = pieces_per_cake.
alter table public.products
  add column whole_unit_label text check (whole_unit_label is null or length(trim(whole_unit_label)) between 1 and 12);

alter table public.products
  add constraint whole_unit_label_whole_only check (whole_unit_label is null or sell_mode = 'whole_and_pieces');
