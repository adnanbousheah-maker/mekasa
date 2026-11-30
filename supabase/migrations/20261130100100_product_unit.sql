-- 30 نوفمبر: وحدة لكل صنف بيتعدّ بالحبة (مثلاً كروكان البندق بالكيلو). فراغ = قطعة (والصوصات لتر).
-- الكمية بقاعدة البيانات = عدد الوحدات (عدد صحيح) متل الصوصات.
alter table public.products
  add column unit_label text check (unit_label is null or length(trim(unit_label)) between 1 and 12);

alter table public.products
  add constraint unit_label_pieces_only check (unit_label is null or sell_mode = 'pieces_only');
