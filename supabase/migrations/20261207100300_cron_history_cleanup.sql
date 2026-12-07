-- 7 ديسمبر (خطة السرعة، المرحلة 4): التذكير كل دقيقة بيكتب سطر بـ cron.job_run_details،
-- وما حدا كان يمسحه (65 ألف سطر). كل يوم منمسح الأقدم من 7 أيام.
select cron.schedule('mekasa-cron-history-cleanup', '23 3 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$);
