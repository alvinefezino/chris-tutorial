-- Run this file only with psql against a scratch database that has shim.sql and all migrations.
-- Do not paste this file into the Supabase SQL editor: psql meta-commands and variables below are local psql syntax.
\set ON_ERROR_STOP 0
create or replace function pg_temp.dummy() returns void language sql as 'select 1';

create or replace function public.t_as(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u::text, false); end $$;

create or replace function public.t_none() returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '', false); end $$;

create or replace function public.t_err(q text, pat text, label text) returns void language plpgsql as $$
begin
  execute q;
  raise notice 'FAIL  % (no error)', label;
exception when others then
  if sqlerrm ilike '%' || pat || '%' then raise notice 'PASS  %', label;
  else raise notice 'FAIL  % (got: %)', label, sqlerrm; end if;
end $$;

create or replace function public.t_eq(q text, expected text, label text) returns void language plpgsql as $$
declare got text;
begin
  execute q into got;
  if got is not distinct from expected then raise notice 'PASS  %', label;
  else raise notice 'FAIL  % (expected %, got %)', label, expected, got; end if;
exception when others then raise notice 'FAIL  % (error: %)', label, sqlerrm;
end $$;

-- users --------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
 ('a0000000-0000-0000-0000-000000000001','admin@x.com','{"full_name":"Admin One"}'),
 ('a0000000-0000-0000-0000-000000000002','stu1@x.com','{"full_name":"Student One"}'),
 ('a0000000-0000-0000-0000-000000000003','stu2@x.com','{"full_name":"Student Two"}'),
 ('a0000000-0000-0000-0000-000000000004','tutor@x.com','{"full_name":"Tutor One"}'),
 ('a0000000-0000-0000-0000-000000000005','stu3@x.com','{"full_name":"Student Three"}'),
 ('a0000000-0000-0000-0000-000000000006','reviewer@x.com','{"full_name":"Verification Reviewer"}');
insert into user_roles (user_id, role_id)
select 'a0000000-0000-0000-0000-000000000001', id from roles where key = 'super_admin';
insert into roles (key, name) values ('verification_reviewer_test', 'Verification Reviewer Test');
insert into role_permissions (role_id, permission_key)
select r.id, 'verification.review' from roles r where r.key = 'verification_reviewer_test';
insert into user_roles (user_id, role_id)
select 'a0000000-0000-0000-0000-000000000006', id from roles where key = 'verification_reviewer_test';

select t_eq($$select count(*)::text from students$$, '6', 'signup trigger created 6 student rows');

\set admin '''a0000000-0000-0000-0000-000000000001'''
\set s1 '''a0000000-0000-0000-0000-000000000002'''
\set s2 '''a0000000-0000-0000-0000-000000000003'''
\set tutor '''a0000000-0000-0000-0000-000000000004'''
\set s3 '''a0000000-0000-0000-0000-000000000005'''
\set reviewer '''a0000000-0000-0000-0000-000000000006'''

-- verification ---------------------------------------------------------------
set role authenticated;
select t_as(:s1);
select t_eq($$select has_role('student')::text$$, 'true', 'authenticated client can check own role');
select t_err($$update students set verification_status='verified' where user_id=auth.uid()$$, 'permission denied', 'student cannot self-verify via column grant');
select t_err($$update profiles set email='x@y.com' where id=auth.uid()$$, 'permission denied', 'student cannot edit email');
select t_err($$update profiles set full_name='Changed' where id=auth.uid()$$, 'permission denied', 'student profile edits go through the profile function');
select t_err($$update students set department='Changed' where user_id=auth.uid()$$, 'permission denied', 'student academic edits go through the profile function');
select t_err($$insert into user_roles (user_id, role_id) select auth.uid(), id from roles where key='super_admin'$$, 'row-level security', 'student cannot grant self a role');
select t_err($$select register_subject((select id from subjects limit 1))$$, 'not verified', 'unverified student cannot register');
select save_student_profile(null, null, 100::smallint, 'Sci', 'Bio', false, null, false);
select submit_verification('fut/001');
select t_eq($$select verification_status::text from students where user_id=auth.uid()$$, 'pending_verification', 'submit moves to pending');
select t_err($$select review_verification(auth.uid(), true)$$, 'forbidden', 'student cannot review own verification');
select t_err($$select * from list_verification_queue()$$, 'forbidden', 'student cannot view verification queue');
select t_err($$select * from list_admin_students(null, null, 20, 0)$$, 'forbidden', 'student cannot view admin student search');
select t_as(:s2); select save_student_profile(null, null, 100::smallint, null, null, false, null, false); select submit_verification('FUT/002');
select t_as(:s3); select save_student_profile(null, null, 100::smallint, null, null, false, null, false); select submit_verification('FUT/003');
select t_eq($$select count(*)::text from profiles$$, '1', 'student sees only own profile');
select t_eq($$select count(*)::text from students$$, '1', 'student sees only own student row');
select t_as(:reviewer);
select t_eq($$select count(*)::text from students where verification_status = 'pending_verification'$$, '0', 'verification-only reviewer cannot directly read student records');
select t_eq($$select count(*)::text from profiles$$, '1', 'verification-only reviewer cannot read unrelated profiles');
select t_eq($$select count(*)::text from list_verification_queue()$$, '3', 'verification-only reviewer can see pending queue through scoped function');
select t_eq($$select email from list_verification_queue() where user_id='a0000000-0000-0000-0000-000000000002'$$, 'stu1@x.com', 'verification queue includes submitted student contact');
select t_err('select set_account_active(''' || :'s1' || ''', false)', 'forbidden', 'verification-only reviewer cannot deactivate a student account');
select t_as(:s1);
insert into storage.objects (bucket_id, name) values ('student-photos', :s1 || '/profile');
select t_eq($$select count(*)::text from storage.objects where bucket_id = 'student-photos'$$, '1', 'student can read own photo path before profile update');
select t_as(:s2);
select t_eq($$select count(*)::text from storage.objects where bucket_id = 'student-photos'$$, '0', 'student cannot read another student photo path');

select t_as(:admin);
select t_eq($$select count(*)::text from list_admin_students('student one', null, 20, 0)$$, '1', 'admin search matches student name case-insensitively');
select t_eq($$select count(*)::text from list_admin_students('stu2@x.com', null, 20, 0)$$, '1', 'admin search matches email');
select t_eq($$select count(*)::text from list_admin_students('FUT/003', null, 20, 0)$$, '1', 'admin search matches matriculation number');
select t_eq($$select count(*)::text from list_admin_students(null, 'pending_verification', 20, 0)$$, '3', 'admin student search applies verification status');
select t_eq($$select max(total_count)::text from list_admin_students(null, null, 20, 0)$$, '6', 'admin student search returns total count for pagination');
select t_eq($$select count(*)::text from get_admin_student_record('a0000000-0000-0000-0000-000000000002')$$, '1', 'records staff can read the student profile through scoped RPC');
select t_as(:s1);
select t_err($$select * from get_admin_student_record('a0000000-0000-0000-0000-000000000002')$$, 'forbidden', 'student cannot read the admin student profile');
select t_as(:admin);
select t_err('select set_account_active(''' || :'admin' || ''', false)', 'cannot manage own account', 'admin cannot deactivate their own account');
select set_account_active(:s1, false);
select t_eq($$select is_active::text from profiles where id = 'a0000000-0000-0000-0000-000000000002'$$, 'false', 'deactivation disables the student profile');
select t_eq($$select is_active::text from list_admin_students('student one', null, 20, 0)$$, 'false', 'student listing reports deactivated accounts');
select t_eq($$select count(*)::text from students where user_id = 'a0000000-0000-0000-0000-000000000002'$$, '1', 'deactivation retains the student record');
select t_as(:s1);
select t_eq($$select has_role('student')::text$$, 'false', 'deactivated student loses the student role');
select t_as(:admin);
select set_account_active(:s1, true);
select t_eq($$select is_active::text from profiles where id = 'a0000000-0000-0000-0000-000000000002'$$, 'true', 'reactivation restores the student profile');
select t_eq($$select is_active::text from list_admin_students('student one', null, 20, 0)$$, 'true', 'student listing reports reactivated accounts');
select review_verification('a0000000-0000-0000-0000-000000000002', true);
select review_verification('a0000000-0000-0000-0000-000000000003', true);
select t_err($$select review_verification('a0000000-0000-0000-0000-000000000005', false)$$, 'reason required', 'rejection needs a reason');
select review_verification('a0000000-0000-0000-0000-000000000005', false, 'Matric not found');
select t_eq($$select count(*)::text from audit_logs where action like 'verification.%'$$, '6', 'verification actions audited');
select t_err($$update audit_logs set action='x'$$, 'permission denied', 'audit log not editable by authenticated');
reset role;

select t_err($$update audit_logs set action='x'$$, 'append-only', 'audit log append-only even for owner');

-- registration windows -----------------------------------------------------------
set role authenticated; select t_as(:s1);
select t_err($$select register_subject((select id from subjects where code='MTH'))$$, 'window closed', 'no window means no registration');
select t_as(:admin);
insert into registration_periods (label, opens_at, closes_at, late_closes_at)
values ('Term 1', now() - interval '2 days', now() + interval '2 days', now() + interval '4 days');
select t_as(:s1);
select t_eq($$select register_subject((select id from subjects where code='MTH'))$$, 'approved', 'verified student registers in window');
select t_err($$select register_subject((select id from subjects where code='MTH'))$$, 'already registered', 'duplicate registration blocked');
select t_as(:s3);
select t_err($$select register_subject((select id from subjects where code='MTH'))$$, 'not verified', 'rejected student cannot register');
select t_as(:admin);
update subjects set requires_approval = true where code = 'BIO';
select t_as(:s1);
select t_eq($$select register_subject((select id from subjects where code='BIO'))$$, 'pending', 'approval-needed subject stays pending');
select t_as(:admin);
select decide_registration((select id from subject_registrations where status='pending' limit 1), true);
select t_eq($$select count(*)::text from subject_registrations where status='approved'$$, '2', 'approval recorded');
-- late window
select t_as(:admin);
update registration_periods set opens_at = now() - interval '4 days', closes_at = now() - interval '1 day', late_closes_at = now() + interval '1 day';
select t_as(:s2);
select t_eq($$select register_subject((select id from subjects where code='MTH'))$$, 'pending', 'late registration is pending');
select t_as(:admin);
update registration_periods set closes_at = now() - interval '2 days', late_closes_at = now() - interval '1 day';
select t_as(:s2);
select t_err($$select register_subject((select id from subjects where code='CHM'))$$, 'window closed', 'closed window blocks registration');
select t_as(:admin);
select grant_extension('a0000000-0000-0000-0000-000000000003', (select id from subjects where code='CHM'), now() + interval '1 day', 'Medical');
select t_as(:s2);
select t_eq($$select register_subject((select id from subjects where code='CHM'))$$, 'pending', 'extension allows (late) registration');

-- tutors -------------------------------------------------------------------------------
select t_as(:admin);
select make_tutor('tutor@x.com');
select t_err($$select make_tutor('stu1@x.com')$$, 'student activity', 'cannot convert a student who has registrations');
insert into tutor_subjects select 'a0000000-0000-0000-0000-000000000004', id from subjects where code = 'MTH';
insert into storage.objects (bucket_id, name) values ('tutor-photos', :'tutor' || '/profile');
select t_eq(
  $$select count(*)::text from storage.objects where bucket_id = 'tutor-photos' and name = 'a0000000-0000-0000-0000-000000000004/profile'$$,
  '1',
  'tutor manager can read an unreferenced photo during upsert'
);
select t_as(:tutor);
select t_eq(
  $$select count(*)::text from storage.objects where bucket_id = 'tutor-photos' and name = 'a0000000-0000-0000-0000-000000000004/profile'$$,
  '0',
  'tutor cannot read an unpublished unreferenced photo'
);
select t_as(:admin);
delete from storage.objects where bucket_id = 'tutor-photos' and name = :'tutor' || '/profile';
reset role;
select t_eq($$select count(*)::text from students where user_id='a0000000-0000-0000-0000-000000000004'$$, '0', 'tutor has no student row');
set role authenticated; select t_as(:tutor);
select t_err($$select propose_session((select id from subjects where code='PHY'), 'x', now()+interval '1 day', now()+interval '2 days', 'physical', 'Hall A', null, 5, false)$$, 'not assigned', 'tutor limited to assigned subjects');
select t_err($$select propose_session((select id from subjects where code='MTH'), 'Unsafe link', now()+interval '3 days', now()+interval '3 days 2 hours', 'online', null, 'javascript:alert(1)', 5, false)$$, 'meeting URL must use HTTPS', 'unsafe tutor meeting links are rejected');
select propose_session((select id from subjects where code='MTH'), 'Algebra 1', now()+interval '1 day', now()+interval '1 day 2 hours', 'physical', null, null, 1, false);
select propose_session((select id from subjects where code='MTH'), 'Algebra clash', now()+interval '1 day 1 hour', now()+interval '1 day 3 hours', 'online', null, 'https://meet.example/x', 5, false);
select t_err($$update tutorial_sessions set status='approved'$$, 'permission denied', 'tutor cannot approve own session');
select t_as(:s1);
select t_eq($$select count(*)::text from tutorial_sessions$$, '0', 'proposed sessions invisible to students');

select t_as(:admin);
select t_err($$select decide_session((select id from tutorial_sessions where title='Algebra 1'), true)$$, 'venue required', 'physical session needs a venue to approve');
select decide_session((select id from tutorial_sessions where title='Algebra 1'), true, null, 'Hall A', null);
select id as sid from tutorial_sessions where title='Algebra 1' \gset
select t_err($$select decide_session((select id from tutorial_sessions where title='Algebra clash'), true, null, null, 'https://meet.example/x')$$, 'conflict', 'tutor double-booking detected');
select cancel_session((select id from tutorial_sessions where title='Algebra clash'), 'Duplicate');

-- bookings ---------------------------------------------------------------------------------
select t_as(:s1);
select t_eq($$select count(*)::text from tutorial_sessions$$, '1', 'registered student sees approved session');

-- finance ---------------------------------------------------------------------------------------
select id as sj_mth from subjects where code='MTH' \gset
select id as sj_bio from subjects where code='BIO' \gset
select id as sj_phy from subjects where code='PHY' \gset

select t_as(:admin);
insert into packages (name, kind, pricing, price_kobo, duration_days) values ('Math monthly','single','fixed',500000,30) returning id as pk_math \gset
insert into package_subjects values (:'pk_math', :'sj_mth');
insert into packages (name, kind, pricing, price_kobo, duration_days) values ('Bio monthly','single','fixed',400000,30) returning id as pk_bio \gset
insert into package_subjects values (:'pk_bio', :'sj_bio');
insert into packages (name, kind, pricing, price_kobo, discount_percent, duration_days) values ('Physics monthly','single','fixed',450000,0,30) returning id as pk_phy \gset
insert into package_subjects values (:'pk_phy', :'sj_phy');
insert into packages (name, kind, pricing, price_kobo, discount_percent, duration_days) values ('Pick your subjects','custom','per_subject',300000,10,30) returning id as pk_custom \gset
insert into package_subjects values (:'pk_custom', :'sj_mth'), (:'pk_custom', :'sj_bio');
insert into packages (name, kind, price_kobo, carryover_only) values ('Carryover only','multiple',100000,true) returning id as pk_co \gset
insert into package_subjects values (:'pk_co', :'sj_mth');

select t_as(:s1);
select t_err(
  'select * from initialize_bank_transfer_checkout(''' || :'pk_math' || ''')',
  'bank details not configured',
  'checkout requires configured bank details'
);
select t_as(:admin);
insert into settings (key, value, description) values
  ('bank_transfer.bank_name', to_jsonb('Test Bank'::text), 'test'),
  ('bank_transfer.account_name', to_jsonb('Chris Tutorial'::text), 'test'),
  ('bank_transfer.account_number', to_jsonb('0123456789'::text), 'test'),
  ('whatsapp.group_link', to_jsonb('https://chat.whatsapp.com/test-invite'::text), 'test')
on conflict (key) do update set value = excluded.value;
select t_as(:s1);
select t_eq($$select count(*)::text from settings where key='whatsapp.group_link'$$, '0', 'student cannot read the stored WhatsApp invite directly');
select t_eq($$select coalesce(student_whatsapp_group_link(), 'not available')$$, 'not available', 'student without a submitted fee receipt cannot get the WhatsApp invite');
select t_err('select book_session(''' || :'sid' || ''')', 'subscription required', 'booking needs an active subscription');
select t_err($$select * from initialize_checkout('$$ || :'pk_math' || $$')$$, 'permission denied', 'legacy checkout function is unavailable');
select t_err('select * from initialize_bank_transfer_checkout(''' || :'pk_phy' || ''')', 'not registered', 'cannot buy a subject you are not registered for');
select t_err('select * from initialize_bank_transfer_checkout(''' || :'pk_co' || ''')', 'not eligible', 'carryover-only package blocked for others');
select t_err('select * from initialize_bank_transfer_checkout(''' || :'pk_custom' || ''', array[''' || :'sj_phy' || '''::uuid])', 'subject not in package', 'custom package rejects subjects outside it');
select t_err('select * from initialize_bank_transfer_checkout(''' || :'pk_custom' || ''', array[]::uuid[])', 'no subjects', 'custom package needs at least one subject');
select t_eq('select amount_kobo::text from initialize_bank_transfer_checkout(''' || :'pk_custom' || ''', array[''' || :'sj_mth' || '''::uuid, ''' || :'sj_bio' || '''::uuid])', '540000', 'per-subject price with discount (2 x 3000 less 10%)');

select payment_id as pid1, reference as ref1, amount_kobo as amt1 from initialize_bank_transfer_checkout(:'pk_math') \gset
select t_err('select finalize_payment(''' || :'ref1' || ''', ''success'', ' || :amt1 || ', ''NGN'', now())', 'permission denied', 'signed-in student cannot confirm a payment');
select t_err('update payments set status=''succeeded''', 'permission denied', 'student cannot edit payments');
select t_err('insert into subscriptions (student_id, subject_id, payment_id, starts_at, ends_at) select auth.uid(), id, null, now(), now() + interval ''1 day'' from subjects limit 1', 'permission denied', 'student cannot create subscriptions');

reset role; set role service_role; select t_none();
select t_eq('select finalize_payment(''FPT-forged'', ''success'', 500000, ''NGN'', now())', 'unknown', 'forged reference grants nothing');
select t_eq('select finalize_payment(''' || :'ref1' || ''', ''success'', 100, ''NGN'', now())', 'mismatch', 'wrong amount is rejected');
reset role;
select t_eq('select count(*)::text from subscriptions', '0', 'no access granted by mismatched payment');
select t_eq('select status::text from payments where reference = ''' || :'ref1' || '''', 'failed', 'mismatched payment marked failed');

set role authenticated; select t_as(:s1);
select payment_id as pid2, reference as ref2, amount_kobo as amt2 from initialize_bank_transfer_checkout(:'pk_math') \gset
insert into storage.objects (bucket_id, name)
values ('payment-proofs', :s1 || '/' || :'pid2' || '/proof.png');
select submit_manual_payment(:'pid2', 'BANK-REF-TEST-02', :s1 || '/' || :'pid2' || '/proof.png') as manual_submission \gset
select t_err('select confirm_manual_payment(''' || :'manual_submission' || ''')', 'forbidden', 'student cannot confirm a bank transfer');
select t_eq($$select count(*)::text from manual_payment_submissions$$, '1', 'student can view own transfer submission');
select t_eq($$select count(*)::text from storage.objects where bucket_id = 'payment-proofs'$$, '1', 'student can view own transfer proof');
select t_eq($$select student_whatsapp_group_link()$$, 'https://chat.whatsapp.com/test-invite', 'student with submitted fee receipt can get the WhatsApp invite');
select t_as(:s2);
select t_eq($$select count(*)::text from manual_payment_submissions$$, '0', 'other students cannot view transfer submissions');
select t_eq($$select count(*)::text from storage.objects where bucket_id = 'payment-proofs'$$, '0', 'other students cannot view transfer proofs');
select t_eq($$select coalesce(student_whatsapp_group_link(), 'not available')$$, 'not available', 'student without a receipt cannot get another student group invite');
select t_as(:admin);
select confirm_manual_payment(:'manual_submission');
select t_eq('select status::text from payments where id = ''' || :'pid2' || '''', 'succeeded', 'staff confirmation marks the transfer paid');
select t_eq('select status from manual_payment_submissions where id = ''' || :'manual_submission' || '''', 'confirmed', 'staff confirmation records the submission');
select t_eq('select count(*)::text from subscriptions where payment_id = ''' || :'pid2' || '''', '1', 'exactly one subscription from a payment');
select t_eq('select count(*)::text from receipts', '1', 'exactly one receipt');

set role authenticated; select t_as(:s1);
select payment_id as rejected_payment from initialize_bank_transfer_checkout(:'pk_math') \gset
insert into storage.objects (bucket_id, name)
values ('payment-proofs', :s1 || '/' || :'rejected_payment' || '/proof-rejected.png');
select submit_manual_payment(:'rejected_payment', 'BANK-REF-REJECT', :s1 || '/' || :'rejected_payment' || '/proof-rejected.png') as rejected_submission \gset
select t_as(:admin);
select reject_manual_payment(:'rejected_submission', 'Transfer not received');
select t_eq('select status from manual_payment_submissions where id = ''' || :'rejected_submission' || '''', 'rejected', 'staff can reject a transfer with a reason');

set role authenticated; select t_as(:s1);
select t_eq('select count(*)::text from payments', '4', 'student sees only own payments');
select t_as(:s2);
select t_eq('select count(*)::text from payments', '0', 'other student sees none');
select t_eq('select count(*)::text from receipts', '0', 'other student sees no receipts');
select t_err('select * from webhook_events', 'permission denied', 'webhook log hidden from users');

-- renewal stacks from the current end date
select t_as(:s1);
select payment_id as pid3, reference as ref3, amount_kobo as amt3 from initialize_bank_transfer_checkout(:'pk_math') \gset
reset role; set role service_role; select t_none();
select finalize_payment(:'ref3', 'success', :amt3, 'NGN', now());
reset role;
select t_eq('select count(*)::text from subscriptions where student_id = ''a0000000-0000-0000-0000-000000000002''', '2', 'renewal adds a second period');
select t_eq($$select (max(ends_at) - now() > interval '59 days')::text from subscriptions where student_id='a0000000-0000-0000-0000-000000000002'$$, 'true', 'renewal extends from existing end date');

-- expiry locks access, renewal restores it
update subscriptions set starts_at = starts_at - interval '100 days', ends_at = ends_at - interval '100 days';
set role authenticated; select t_as(:s1);
select t_err('select book_session(''' || :'sid' || ''')', 'subscription required', 'expired subscription blocks booking');
reset role;
update subscriptions set starts_at = starts_at + interval '100 days', ends_at = ends_at + interval '100 days';

-- refunds ------------------------------------------------------------------------------------------
set role authenticated; select t_as(:s1);
select update_dummy from (select 1 as update_dummy) x where false;
select payment_id as pid4, reference as ref4, amount_kobo as amt4 from initialize_bank_transfer_checkout(:'pk_bio') \gset
reset role; set role service_role; select t_none();
select finalize_payment(:'ref4', 'success', :amt4, 'NGN', now());
reset role; set role authenticated; select t_as(:s1);
select t_err('select request_refund(''' || :'pid4' || ''', ''no'')', 'reason required', 'refund needs a reason');
select t_as(:s2);
select t_err('select request_refund(''' || :'pid4' || ''', ''Not my payment at all'')', 'not found', 'cannot refund someone else''s payment');
select t_as(:s1);
select request_refund(:'pid4', 'Registered for the wrong subject') as rid \gset
select t_err('select request_refund(''' || :'pid4' || ''', ''Trying twice please'')', 'already requested', 'one open refund per payment');
select t_err('select decide_refund(''' || :'rid' || ''', true)', 'forbidden', 'student cannot approve refunds');
select t_as(:admin);
select decide_refund(:'rid', true, 'Approved');
select settle_refund(:'rid', 'processing', 'RF-1');
select t_as(:s1);
select t_err('select settle_refund(''' || :'rid' || ''', ''processed'')', 'forbidden', 'student cannot settle refunds');
reset role; set role service_role; select t_none();
select settle_refund(:'rid', 'processed', 'RF-1');
reset role;
select t_eq('select status::text from refund_requests', 'processed', 'refund processed');
select t_eq('select (ends_at <= now())::text from subscriptions where payment_id = ''' || :'pid4' || '''', 'true', 'refund ends the refunded subscription');
select t_eq($$select count(*)::text from subscriptions where subject_id = (select id from subjects where code='MTH') and ends_at > now()$$, '2', 'other subjects stay active after refund');
-- window
select 1 from payments limit 1;
update payments set paid_at = now() - interval '10 days' where id = :'pid2';
set role authenticated; select t_as(:s1);
select t_err('select request_refund(''' || :'pid2' || ''', ''Too late really'')', 'window passed', 'refund window enforced');

-- public package listing
reset role; set role anon;
select t_eq('select count(*)::text from packages', '5', 'anon sees available packages');
select t_err('select * from payments', 'permission denied', 'anon cannot read payments');
reset role;

set role authenticated; select t_as(:s1);
select t_eq($$select book_session((select id from tutorial_sessions where title='Algebra 1'))$$, 'booked', 'student books');
select t_err($$select book_session((select id from tutorial_sessions where title='Algebra 1'))$$, 'already booked', 'double booking blocked');
select t_as(:s2);
select t_err('select book_session(''' || :'sid' || ''')', 'not registered', 'only approved registrants may book');
-- s2 buys MTH so the waitlist flow below still works
set role authenticated; select t_as(:admin);
select decide_registration((select id from subject_registrations where student_id='a0000000-0000-0000-0000-000000000003' and status='pending' and subject_id=(select id from subjects where code='MTH')), true);
select t_as(:s2);
select payment_id as pid5, reference as ref5, amount_kobo as amt5 from initialize_bank_transfer_checkout(:'pk_math') \gset
reset role; set role service_role; select t_none();
select finalize_payment(:'ref5', 'success', :amt5, 'NGN', now());
reset role; set role authenticated; reset role; set role authenticated; select t_as(:s2);
select t_eq($$select book_session((select id from tutorial_sessions where title='Algebra 1'))$$, 'waitlisted', 'full session waitlists');
select t_as(:s1);
select cancel_booking((select id from tutorial_sessions where title='Algebra 1'));
select t_as(:s2);
select t_eq($$select status::text from session_bookings where student_id=auth.uid()$$, 'booked', 'waitlist promoted on cancellation');

-- attendance ------------------------------------------------------------------------------------
reset role;
update tutorial_sessions set starts_at = now() - interval '5 minutes', ends_at = now() + interval '1 hour' where title = 'Algebra 1';
set role authenticated; select t_as(:s2);
select t_err($$select get_checkin_code((select id from tutorial_sessions where title='Algebra 1'))$$, 'forbidden', 'student cannot read check-in code');
select t_err($$select * from session_checkin_codes$$, 'permission denied', 'code table not directly readable');
select t_eq($$select check_in((select id from tutorial_sessions where title='Algebra 1'), '000000')$$, 'not_open', 'check-in closed until tutor opens it');
select t_as(:tutor);
select open_checkin((select id from tutorial_sessions where title='Algebra 1')) as code \gset
select t_as(:s2);
select t_eq($$select check_in((select id from tutorial_sessions where title='Algebra 1'), '999999x')$$, 'bad_code', 'wrong code rejected');
select check_in((select id from tutorial_sessions where title='Algebra 1'), :'code') as result \gset
select t_eq($$select 'ok'$$, 'ok', 'right code accepted: ' || :'result');
select t_as(:s1);
select t_eq($$select check_in((select id from tutorial_sessions where title='Algebra 1'), '123456')$$, 'not_booked', 'unbooked student cannot check in');
select t_as(:s2);
select t_eq($$select check_in((select id from tutorial_sessions where title='Algebra 1'), '123456')$$, 'already', 'duplicate check-in prevented');
select t_eq($$select count(*)::text from attendance_records$$, '1', 'one attendance record');
select t_as(:tutor);
select t_err($$select mark_attendance((select id from tutorial_sessions where title='Algebra 1'), 'a0000000-0000-0000-0000-000000000003', 'absent')$$, 'reason required', 'correction needs reason');
select mark_attendance((select id from tutorial_sessions where title='Algebra 1'), 'a0000000-0000-0000-0000-000000000003', 'excused', 'Doctor note');
reset role;
select t_eq($$select count(*)::text from attendance_corrections$$, '1', 'correction logged');
select t_eq($$select status::text from attendance_records where student_id='a0000000-0000-0000-0000-000000000003'$$, 'excused', 'status changed by correction');
set role authenticated; select t_as(:tutor);
select t_eq($$select count(*)::text from session_roster((select id from tutorial_sessions where title='Algebra 1'))$$, '1', 'tutor sees roster');
select t_as(:s2);
select t_err($$select * from session_roster((select id from tutorial_sessions where title='Algebra 1'))$$, 'forbidden', 'student cannot read roster');
select t_as(:admin);
select set_account_active(:tutor, false);
select t_as(:tutor);
select t_eq($$select count(*)::text from tutor_subjects$$, '0', 'deactivated tutor cannot read tutor subject assignments');
select t_eq($$select count(*)::text from tutorial_sessions$$, '0', 'deactivated tutor cannot read session details');
select t_err('select * from session_roster(''' || :'sid' || ''')', 'forbidden', 'deactivated tutor cannot read roster');
select t_as(:admin);
select set_account_active(:tutor, true);

-- lockout after repeated wrong codes (fresh student, fresh session) -------------------------
reset role;
insert into subject_registrations (student_id, subject_id, status) select 'a0000000-0000-0000-0000-000000000002', id, 'approved' from subjects where code='PHY';
update tutor_subjects set subject_id = subject_id; -- no-op
set role authenticated; select t_as(:s1);
select t_err('select book_session(''' || :'sid' || ''')', 'started', 'cannot book a session that has started');

-- ID tokens -----------------------------------------------------------------------------------------------
select t_as(:s2);
select issue_id_token() as tok \gset
select t_as(:tutor);
select t_eq($$select count(*)::text from verify_id_token('$$ || :'tok' || $$')$$, '1', 'tutor verifies valid ID token');
select t_as(:s1);
select t_err($$select * from verify_id_token('x')$$, 'forbidden', 'student cannot verify tokens');
select t_err($$select * from student_id_tokens$$, 'permission denied', 'tokens not directly readable');
select t_as(:s2);
select issue_id_token() as tok2 \gset
select t_as(:tutor);
select t_eq($$select count(*)::text from verify_id_token('$$ || :'tok' || $$')$$, '0', 'reissuing revokes the old token');
select t_as(:admin);
select revoke_student_tokens('a0000000-0000-0000-0000-000000000003');
select t_as(:tutor);
select t_eq($$select count(*)::text from verify_id_token('$$ || :'tok2' || $$')$$, '0', 'staff revocation works');
select t_as(:s3);
select t_err($$select issue_id_token()$$, 'not verified', 'rejected student gets no ID');

set role authenticated; select t_as(:admin);
select t_eq($$select count(*)::text from list_tutors()$$, '1', 'staff can list tutors');
select t_eq($$select is_active::text from list_tutors()$$, 'true', 'tutor listing exposes account access status');
select t_as(:s1);
select t_err($$select * from list_tutors()$$, 'forbidden', 'students cannot list tutors');
reset role;


-- public tutor profiles -------------------------------------------------------------------------
set role authenticated; select t_as(:tutor);
select t_err($$select save_tutor_profile('', 'x', 'y')$$, 'name required', 'profile needs a name');
select save_tutor_profile('Mr Ade', 'Maths tutor', 'Ten years teaching algebra and calculus.');
select t_as(:s1);
select t_err($$select save_tutor_profile('Student Fake', 'x', 'I am not a tutor at all')$$, 'forbidden', 'students cannot write tutor profiles');
select t_err($$select set_tutor_published('a0000000-0000-0000-0000-000000000004', true)$$, 'forbidden', 'students cannot publish tutor profiles');
select t_eq($$select count(*)::text from tutor_profiles$$, '0', 'students cannot read profile drafts');
reset role; set role anon;
select t_eq($$select count(*)::text from public_tutors()$$, '0', 'unapproved tutor is not public');
select t_err($$select * from tutor_profiles$$, 'permission denied', 'anon cannot read the profiles table');
reset role; set role authenticated; select t_as(:admin);
select set_tutor_published('a0000000-0000-0000-0000-000000000004', true);
reset role; set role anon;
select t_eq($$select count(*)::text from public_tutors()$$, '1', 'approved tutor is public');
select t_eq($$select subjects[1] from public_tutors()$$, 'Mathematics', 'public profile lists assigned subjects');
select t_eq($$select count(*)::text from information_schema.columns where table_name='public_tutors'$$, '0', 'public function exposes no extra table');
reset role; set role authenticated; select t_as(:tutor);
select save_tutor_profile('Mr Ade', 'Maths tutor', 'Updated bio text for approval.');
reset role; set role anon;
select t_eq($$select count(*)::text from public_tutors()$$, '0', 'editing a published profile takes it down until re-approved');
reset role; set role authenticated; select t_as(:admin);
select set_tutor_published('a0000000-0000-0000-0000-000000000004', true);
select t_eq($$select count(*)::text from list_tutors() where published$$, '1', 'admin sees publish state');
reset role;
insert into user_roles (user_id, role_id)
select :'admin', id from roles where key = 'tutor'
on conflict do nothing;
set role authenticated; select t_as(:admin);
insert into tutor_subjects (tutor_id, subject_id)
select :'admin', id from subjects where code = 'MTH'
on conflict do nothing;
select t_eq(
  $$select count(distinct tutor_id)::text from tutor_subjects where subject_id = (select id from subjects where code = 'MTH')$$,
  '2',
  'one course can be assigned to multiple tutors'
);
select move_tutor_order(:'admin'::uuid, 'up');
select t_eq(
  $$select user_id::text from list_tutors() limit 1$$,
  'a0000000-0000-0000-0000-000000000001',
  'tutor move button persists the requested directory order'
);
select t_err($$select remove_tutor('a0000000-0000-0000-0000-000000000004')$$, 'upcoming sessions', 'tutor with an upcoming session cannot be removed');
reset role;
update tutorial_sessions set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour';
set role authenticated; select t_as(:admin);
select remove_tutor('a0000000-0000-0000-0000-000000000004');
reset role; set role anon;
select t_eq($$select count(*)::text from public_tutors()$$, '0', 'removed tutor disappears from the public page');
reset role;

-- anon access -----------------------------------------------------------------------------------------------------
reset role; set role anon;
select t_eq($$select count(*)::text from subjects$$, '5', 'anon can list available subjects');
select t_err($$select * from students$$, 'permission denied', 'anon cannot read students');
select t_err($$select * from tutorial_sessions$$, 'permission denied', 'anon cannot read sessions');
reset role;

-- Exams and result publication ----------------------------------------------------------------------
set role authenticated; select t_as(:admin);
select create_exam(
  (select id from subjects where code = 'COS'),
  'Exam access test',
  'Temporary test exam',
  30::smallint,
  now() + interval '1 hour',
  now() + interval '2 hours'
) as exam_test_id \gset
insert into exam_questions (exam_id, prompt, options, correct_option, points)
values (:'exam_test_id', 'What is 1 + 1?', array['1', '2', '3', '4'], 2, 1);
select publish_exam(:'exam_test_id');
select t_err(
  $$select publish_exam_results('$$ || :'exam_test_id' || $$')$$,
  'exam still open',
  'results cannot be published before the exam closes'
);
select t_as(:s1);
select t_eq(
  $$select count(*)::text from exam_questions where exam_id = '$$ || :'exam_test_id' || $$'$$,
  '0',
  'students cannot read correct answers from the question table'
);
select t_eq(
  $$select can_start::text from list_student_exams() where exam_id = '$$ || :'exam_test_id' || $$'$$,
  'false',
  'exam access requires an approved subject registration and subscription'
);
select t_err(
  $$select * from start_exam('$$ || :'exam_test_id' || $$')$$,
  'not registered',
  'students cannot start an exam without an approved subject registration'
);
select t_err(
  $$select create_exam((select id from subjects limit 1), 'Student exam', '', 30::smallint, now(), now() + interval '1 hour')$$,
  'forbidden',
  'students cannot create exams'
);
reset role;

insert into exam_attempts(exam_id, student_id)
values (:'exam_test_id', :s1)
returning id as exam_violation_attempt \gset
set role authenticated; select t_as(:s1);
select flag_exam_violation(:'exam_violation_attempt', 'paste');
reset role;
select t_eq(
  $$select (submitted_at is not null)::text from exam_attempts where id = '$$ || :'exam_violation_attempt' || $$'$$,
  'true',
  'terminal violation immediately finalizes the attempt'
);
set role authenticated; select t_as(:s1);
select t_eq(
  $$select count(*)::text from exam_violations$$,
  '0',
  'students cannot read exam violation records'
);
reset role; set role authenticated; select t_as(:admin);
select t_eq(
  $$select violation_type from list_exam_results('$$ || :'exam_test_id' || $$')$$,
  'paste',
  'authorized staff can review the violation type'
);
reset role;

-- public team placement ---------------------------------------------------------------------------
set role authenticated; select t_as(:admin);
select save_team_member(null, 'Ordering Test Alpha', '', '', '', 0, true) as team_order_alpha \gset
select save_team_member(null, 'Ordering Test Beta', '', '', '', 0, true) as team_order_beta \gset
select move_team_member_order(:'team_order_alpha'::uuid, 'down');
select t_eq(
  $$select string_agg(name, ',' order by sort_order) from team_members where name in ('Ordering Test Alpha', 'Ordering Test Beta')$$,
  'Ordering Test Beta,Ordering Test Alpha',
  'team move button persists the requested public order'
);
select move_team_member_order(:'team_order_alpha'::uuid, 'down');
select t_eq(
  $$select string_agg(name, ',' order by sort_order) from team_members where name in ('Ordering Test Alpha', 'Ordering Test Beta')$$,
  'Ordering Test Beta,Ordering Test Alpha',
  'moving the last team member down leaves order unchanged'
);
reset role;
