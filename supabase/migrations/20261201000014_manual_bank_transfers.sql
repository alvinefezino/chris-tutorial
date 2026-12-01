-- Authenticated clients and RLS policies use this helper to check their own role.
grant execute on function public.has_role(text) to authenticated;

alter table public.payments
  add column payment_method text not null default 'legacy'
    check (payment_method in ('legacy', 'bank_transfer'));
alter table public.payments alter column payment_method set default 'bank_transfer';

alter table public.refund_requests rename column gateway_ref to external_reference;
drop function public.settle_refund(uuid, text, text, text);
create function public.settle_refund(
  p_id uuid,
  p_result text,
  p_external_reference text default null,
  p_note text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare r public.refund_requests;
begin
  if auth.uid() is not null and not public.has_permission('refunds.process') then
    raise exception 'forbidden';
  end if;
  if p_result not in ('processing', 'processed', 'failed') then raise exception 'bad result'; end if;
  select * into r from public.refund_requests where id = p_id for update;
  if not found or r.status not in ('approved', 'processing', 'failed') then raise exception 'not settleable'; end if;
  update public.refund_requests
     set status = p_result::public.refund_status,
         external_reference = coalesce(p_external_reference, external_reference),
         review_note = coalesce(p_note, review_note)
   where id = p_id;
  if p_result = 'processed' then
    update public.subscriptions set ends_at = least(ends_at, now()) where payment_id = r.payment_id;
  end if;
end $$;
revoke execute on function public.settle_refund(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.settle_refund(uuid, text, text, text) to authenticated, service_role;

insert into public.settings (key, value, description) values
  ('bank_transfer.bank_name', to_jsonb(''::text), 'Bank shown for student transfers'),
  ('bank_transfer.account_name', to_jsonb(''::text), 'Account name shown for student transfers'),
  ('bank_transfer.account_number', to_jsonb(''::text), 'Account number shown for student transfers')
on conflict (key) do nothing;

create table public.manual_payment_submissions (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  student_id uuid not null references public.students(user_id) on delete cascade,
  transfer_reference text not null check (char_length(trim(transfer_reference)) between 4 and 120),
  proof_path text not null check (char_length(proof_path) between 1 and 500),
  status text not null default 'submitted' check (status in ('submitted', 'confirmed', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id),
  review_note text
);
create unique index manual_payment_transfer_reference on public.manual_payment_submissions (lower(transfer_reference));
create unique index manual_payment_one_open_submission on public.manual_payment_submissions (payment_id)
  where status in ('submitted', 'confirmed');

alter table public.manual_payment_submissions enable row level security;
revoke all on public.manual_payment_submissions from anon;
revoke insert, update, delete on public.manual_payment_submissions from authenticated;
grant select on public.manual_payment_submissions to authenticated;
create policy manual_payment_submissions_select on public.manual_payment_submissions for select to authenticated
  using (student_id = auth.uid() or public.has_permission('billing.manage'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-proofs',
  'payment-proofs',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Students and billing staff can view payment proofs"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.has_permission('billing.manage')
    )
  );

create policy "Students can upload payment proofs for their own orders"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.payments p
      where p.id::text = (storage.foldername(name))[2]
        and p.student_id = auth.uid()
        and p.payment_method = 'bank_transfer'
        and p.status = 'pending'
    )
  );

create or replace function public.initialize_bank_transfer_checkout(
  p_package uuid,
  p_subjects uuid[] default null
) returns table (payment_id uuid, reference text, amount_kobo integer, email text)
language plpgsql security definer set search_path = public as $$
begin
  if exists (
    select 1
      from unnest(array[
        'bank_transfer.bank_name',
        'bank_transfer.account_name',
        'bank_transfer.account_number'
      ]::text[]) as required_setting(key)
     where not exists (
       select 1 from public.settings s
        where s.key = required_setting.key
          and nullif(trim(s.value #>> '{}'), '') is not null
     )
  ) then
    raise exception 'bank details not configured';
  end if;

  return query
    select * from public.initialize_checkout(p_package, p_subjects);
end $$;

revoke execute on function public.initialize_checkout(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.initialize_bank_transfer_checkout(uuid, uuid[]) from public, anon;
grant execute on function public.initialize_bank_transfer_checkout(uuid, uuid[]) to authenticated;

create or replace function public.abandon_stale_bank_transfers(p_hours integer default 24) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.has_permission('billing.manage') then raise exception 'forbidden'; end if;
  if p_hours not between 1 and 720 then raise exception 'invalid age'; end if;
  update public.payments
     set status = 'abandoned'
   where payment_method = 'bank_transfer'
     and status = 'pending'
     and created_at < now() - make_interval(hours => p_hours);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.abandon_stale_bank_transfers(integer) from public, anon;
grant execute on function public.abandon_stale_bank_transfers(integer) to authenticated;

create or replace function public.submit_manual_payment(
  p_payment uuid,
  p_transfer_reference text,
  p_proof_path text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  p public.payments;
  v_id uuid;
  v_path_prefix text;
begin
  if auth.uid() is null or not public.has_role('student') then raise exception 'student role required'; end if;
  if char_length(trim(coalesce(p_transfer_reference, ''))) not between 4 and 120 then
    raise exception 'invalid transfer reference';
  end if;

  select * into p from public.payments
   where id = p_payment and student_id = auth.uid()
   for update;
  if not found or p.payment_method <> 'bank_transfer' then raise exception 'payment not found'; end if;
  if p.status <> 'pending' then raise exception 'payment is not pending'; end if;

  v_path_prefix := auth.uid()::text || '/' || p.id::text || '/';
  if p_proof_path is null or char_length(p_proof_path) > 500 or left(p_proof_path, length(v_path_prefix)) <> v_path_prefix then
    raise exception 'invalid proof path';
  end if;
  if not exists (
    select 1 from storage.objects
     where bucket_id = 'payment-proofs' and name = p_proof_path
  ) then
    raise exception 'proof image not found';
  end if;

  insert into public.manual_payment_submissions(payment_id, student_id, transfer_reference, proof_path)
  values (p.id, p.student_id, trim(p_transfer_reference), p_proof_path)
  returning id into v_id;
  perform public.write_audit(
    'manual_payment.submitted',
    'payment',
    p.id::text,
    jsonb_build_object('submission_id', v_id)
  );
  return v_id;
exception
  when unique_violation then
    raise exception 'transfer reference already used or a submission is already open';
end $$;

create or replace function public.confirm_manual_payment(p_submission uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s public.manual_payment_submissions;
  p public.payments;
  v_outcome text;
begin
  if not public.has_permission('billing.manage') then raise exception 'forbidden'; end if;
  select * into s from public.manual_payment_submissions where id = p_submission for update;
  if not found or s.status <> 'submitted' then raise exception 'submission not found'; end if;
  select * into p from public.payments where id = s.payment_id for update;
  if not found or p.status <> 'pending' or p.payment_method <> 'bank_transfer' then
    raise exception 'payment is not confirmable';
  end if;

  v_outcome := public.finalize_payment(p.reference, 'success', p.amount_kobo, p.currency, now());
  if v_outcome <> 'succeeded' then raise exception 'payment could not be confirmed'; end if;

  update public.manual_payment_submissions
     set status = 'confirmed', reviewed_at = now(), reviewed_by = auth.uid()
   where id = s.id;
  perform public.write_audit(
    'manual_payment.confirmed',
    'payment',
    p.id::text,
    jsonb_build_object('submission_id', s.id)
  );
end $$;

create or replace function public.reject_manual_payment(p_submission uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare s public.manual_payment_submissions;
begin
  if not public.has_permission('billing.manage') then raise exception 'forbidden'; end if;
  if char_length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'reason required'; end if;
  select * into s from public.manual_payment_submissions where id = p_submission for update;
  if not found or s.status <> 'submitted' then raise exception 'submission not found'; end if;
  update public.manual_payment_submissions
     set status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid(), review_note = trim(p_reason)
   where id = s.id;
  perform public.write_audit(
    'manual_payment.rejected',
    'payment',
    s.payment_id::text,
    jsonb_build_object('submission_id', s.id, 'reason', trim(p_reason))
  );
end $$;

revoke execute on function public.submit_manual_payment(uuid, text, text) from public, anon;
revoke execute on function public.confirm_manual_payment(uuid) from public, anon;
revoke execute on function public.reject_manual_payment(uuid, text) from public, anon;
grant execute on function public.submit_manual_payment(uuid, text, text) to authenticated;
grant execute on function public.confirm_manual_payment(uuid) to authenticated;
grant execute on function public.reject_manual_payment(uuid, text) to authenticated;
