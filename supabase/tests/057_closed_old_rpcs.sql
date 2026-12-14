-- 14 ديسمبر 2026: الدوال القديمة مسكّرة على الموظفين.
begin;
select no_plan();

select ok(not has_function_privilege('authenticated',
  'public.record_waste(uuid, uuid, public.entry_unit, integer, public.waste_reason, text, date, text)', 'execute'),
  'record_waste is closed (waste goes through log_waste with a photo)');
select ok(not has_function_privilege('authenticated',
  'public.record_raw_movement(uuid, public.raw_movement_type, numeric, uuid, text, text)', 'execute'),
  'record_raw_movement is closed');
select ok(not has_function_privilege('authenticated', 'public.mark_request_out(uuid)', 'execute'), 'mark_request_out is closed');
select ok(not has_function_privilege('authenticated', 'public.create_purchase_request(jsonb, text)', 'execute'), 'old purchase requests are closed');
select ok(not has_function_privilege('authenticated', 'public.save_purchase_order(uuid, text, date, jsonb, text)', 'execute'), 'old purchase orders are closed');
select ok(has_function_privilege('authenticated', 'public.log_waste(uuid, uuid, public.entry_unit, integer, uuid, text, date, text, boolean)', 'execute'), 'log_waste stays open');

select * from finish();
rollback;
