-- 14 ديسمبر 2026 (خطة المراجعة 5 و6): فهارس ناقصة، ومسح السجلات القديمة اللي ما حدا بيقرأها.

-- ─── فهارس على أعمدة بيندوّر فيها وما إلها فهرس ───────────────────────
-- الباقي من الطلب (مجموع أسطر الإخراج لكل سطر طلب) بكل شاشة طلبات
create index if not exists dispatch_lines_request_line on public.dispatch_lines (request_line_id);
-- الدفعات: الستوك والجرد والإخراج والإنتاج والتالف لكل دفعة
create index if not exists stock_movements_batch on public.stock_movements (batch_id) where batch_id is not null;
create index if not exists stock_movements_product on public.stock_movements (product_id);
create index if not exists stock_count_lines_batch on public.stock_count_lines (batch_id) where batch_id is not null;
create index if not exists dispatch_line_batches_batch on public.dispatch_line_batches (batch_id);
create index if not exists production_lines_batch on public.production_lines (batch_id);
create index if not exists waste_records_batch on public.waste_records (batch_id) where batch_id is not null;
-- حد استعمال Claude بالساعة لكل موظف
create index if not exists ai_usage_log_staff_created on public.ai_usage_log (staff_id, created_at);

-- ─── المساحة ─────────────────────────────────────────────────────────
-- سجل الكرون: يومين بدل 7 (كان 10MB من 36MB)
select cron.schedule('mekasa-cron-history-cleanup', '23 3 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '2 days' $$);

-- الإشعارات بمركز الإشعارات: المقروء أقدم من 60 يوم، وأي إشعار أقدم من 120 يوم.
-- وسجلات "انبعت التنبيه" (مرة باليوم) بعد 60 يوم ما إلها لزمة.
select cron.schedule('mekasa-notifications-cleanup', '41 3 * * *', $$
  delete from public.notifications
  where (read_at is not null and created_at < now() - interval '60 days')
     or created_at < now() - interval '120 days';
  delete from public.alert_log where sent_at < now() - interval '60 days';
  delete from public.notification_log where sent_at < now() - interval '60 days';
$$);
