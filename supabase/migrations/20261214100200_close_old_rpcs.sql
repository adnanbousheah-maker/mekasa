-- 14 ديسمبر 2026 (خطة المراجعة 3.1): دوال قديمة ما عاد التطبيق يناديها، بس كانت لسا مفتوحة للموظفين.
-- record_waste: التالف صار بـ log_waste (سبب من القائمة وصورة إجبارية)، والقديمة كانت بتسمح بتالف بدون صورة.
-- record_raw_movement: الاستلام صار بـ record_raw_receipt. mark_request_out: الزر صار إخراج حقيقي.
-- دوال طلبات وأوامر الشراء القديمة: المشتريات صارت record_purchase (12 ديسمبر).
-- الدوال بتضل (log_waste وغيرها بينادوها من جوا، وهي security definer)، بس ما حدا بيناديها من برا.

revoke execute on function public.record_waste(uuid, uuid, public.entry_unit, integer, public.waste_reason, text, date, text)
  from public, anon, authenticated;
revoke execute on function public.record_raw_movement(uuid, public.raw_movement_type, numeric, uuid, text, text)
  from public, anon, authenticated;
revoke execute on function public.mark_request_out(uuid) from public, anon, authenticated;
revoke execute on function public.create_purchase_request(jsonb, text) from public, anon, authenticated;
revoke execute on function public.cancel_purchase_request(uuid) from public, anon, authenticated;
revoke execute on function public.mark_purchase_request_seen(uuid) from public, anon, authenticated;
revoke execute on function public.decline_purchase_request(uuid, text) from public, anon, authenticated;
revoke execute on function public.save_purchase_order(uuid, text, date, jsonb, text) from public, anon, authenticated;
revoke execute on function public.send_purchase_order(uuid) from public, anon, authenticated;
