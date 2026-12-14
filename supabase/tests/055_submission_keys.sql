-- 14 ديسمبر 2026: مفاتيح الحفظ (ما في حفظ مرتين).
begin;
select no_plan();

select tests.create_staff('5b5b5b5b-0000-4000-8000-000000000001', 'مفتاح أول', '962797820001', 'SWF', '{branch_staff}');
select tests.create_staff('5b5b5b5b-0000-4000-8000-000000000002', 'مفتاح ثاني', '962797820002', 'JBH', '{branch_staff}');

select tests.authenticate_as('5b5b5b5b-0000-4000-8000-000000000001');
select is(public.claim_submission('5b5b5b5b-1111-4000-8000-000000000001', 'waste') ->> 'status', 'new', 'first claim is new');
select is(public.claim_submission('5b5b5b5b-1111-4000-8000-000000000001', 'waste') ->> 'status', 'pending', 'second claim sees it pending');
select public.finish_submission('5b5b5b5b-1111-4000-8000-000000000001', '{"id": 7}'::jsonb);
select is(public.claim_submission('5b5b5b5b-1111-4000-8000-000000000001', 'waste') -> 'result' ->> 'id', '7', 'a finished key returns the saved result');

select is(public.claim_submission('5b5b5b5b-1111-4000-8000-000000000002', 'waste') ->> 'status', 'new', 'another key');
select public.release_submission('5b5b5b5b-1111-4000-8000-000000000002');
select is(public.claim_submission('5b5b5b5b-1111-4000-8000-000000000002', 'waste') ->> 'status', 'new', 'a released key can be claimed again');

select tests.authenticate_as('5b5b5b5b-0000-4000-8000-000000000002');
select throws_ok(
  $$ select public.claim_submission('5b5b5b5b-1111-4000-8000-000000000001', 'waste') $$,
  '42501', null, 'someone else''s key is refused'
);
select is((select count(*)::int from public.submission_keys), 0, 'staff see only their own keys');
select throws_ok(
  $$ insert into public.submission_keys (key, staff_id, action) values (gen_random_uuid(), auth.uid(), 'x') $$,
  '42501', null, 'no direct writes'
);

select * from finish();
rollback;
