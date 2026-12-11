-- 11 ديسمبر 2026: دور مسؤول المشتريات. القيمة الجديدة لازم تنحفظ قبل ما تنستعمل (الـ migration اللي بعدها).
alter type public.app_role add value if not exists 'purchasing';
-- تنبيهات المشتريات اليومية (مرة باليوم بـ alert_log): أوامر متأخرة، وملخص النواقص.
alter type public.notification_kind add value if not exists 'purchase_late';
alter type public.notification_kind add value if not exists 'purchase_shortages';
