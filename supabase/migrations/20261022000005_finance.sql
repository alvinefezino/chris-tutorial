-- Settings used by finance
insert into public.settings (key, value, description) values
  ('access.require_subscription', '1', '1 = paid features need an active subscription, 0 = off'),
  ('refund.window_days', '7', 'Refund requests are accepted this many days after payment'),
  ('billing.expiry_warning_days', '7', 'Show an expiry warning this many days before a subscription ends')
on conflict (key) do nothing;

-- Packages -------------------------------------------------------------------------
create type public.package_kind as enum ('single', 'multiple', 'bundle', 'custom');
create type public.pricing_mode as enum ('fixed', 'per_subject');

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  kind public.package_kind not null,
  pricing public.pricing_mode not null default 'fixed',
  price_kobo integer not null check (price_kobo > 0),
  discount_percent smallint not null default 0 check (discount_percent between 0 and 100),
  duration_days integer not null default 30 check (duration_days > 0),
  is_available boolean not null default true,
  levels smallint[],                       -- null = every level
  carryover_only boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger packages_updated_at before update on public.packages
for each row execute function public.set_updated_at();
create trigger packages_audit after insert or update or delete on public.packages
for each row execute function public.audit_row_change();

create table public.package_subjects (
  package_id uuid not null references public.packages(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  primary key (package_id, subject_id)
);

-- Payments ---------------------------------------------------------------------------
create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'abandoned');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(user_id),
  package_id uuid not null references public.packages(id),
  reference text not null unique,
  status public.payment_status not null default 'pending',
  currency text not null default 'NGN',
  base_kobo integer not null check (base_kobo > 0),
  discount_kobo integer not null default 0 check (discount_kobo >= 0),
  amount_kobo integer not null check (amount_kobo > 0),
  package_name text not null,          -- snapshots so receipts survive later edits
  subject_ids uuid[] not null,
  duration_days integer not null,
  failure_reason text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (amount_kobo = base_kobo - discount_kobo)
);
create index on public.payments (student_id, created_at desc);
create index on public.payments (status, created_at);
create trigger payments_updated_at before update on public.payments
for each row execute function public.set_updated_at();

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(user_id),
  subject_id uuid not null references public.subjects(id),
  payment_id uuid not null references public.payments(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (payment_id, subject_id),      -- a payment can never grant the same subject twice
  check (ends_at > starts_at)
);
create index on public.subscriptions (student_id, subject_id, ends_at);

create sequence public.receipt_seq;
create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments(id),
  receipt_no text not null unique,
  issued_at timestamptz not null default now()
);

create table public.webhook_events (
  id bigint generated always as identity primary key,
  provider text not null,
  event_type text not null,
  event_key text not null unique,        -- hash of the raw body, so retries are ignored
  payload jsonb not null,
  outcome text,
  received_at timestamptz not null default now()
);

create table public.payment_disputes (
  id uuid primary key default gen_random_uuid(),
  dispute_id text not null unique,
  payment_id uuid references public.payments(id),
  reference text,
  status text,
  amount_kobo integer,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Refunds ------------------------------------------------------------------------------------
create type public.refund_status as enum ('requested', 'approved', 'rejected', 'processing', 'processed', 'failed');

create table public.refund_requests (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id),
  student_id uuid not null references public.students(user_id),
  reason text not null,
  status public.refund_status not null default 'requested',
  reviewed_by uuid references public.profiles(id),
  review_note text,
  gateway_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index one_open_refund_per_payment on public.refund_requests (payment_id)
  where status in ('requested', 'approved', 'processing', 'processed');
create trigger refund_requests_updated_at before update on public.refund_requests
for each row execute function public.set_updated_at();
create trigger refund_requests_audit after insert or update on public.refund_requests
for each row execute function public.audit_row_change();

-- Access ----------------------------------------------------------------------------------------
create or replace function public.has_subject_access(p_student uuid, p_subject uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select setting_int('access.require_subscription', 1) = 0
      or exists (select 1 from subscriptions
                  where student_id = p_student and subject_id = p_subject
                    and starts_at <= now() and ends_at > now());
$$;
revoke execute on function public.has_subject_access(uuid, uuid) from public, anon, authenticated;

-- Checkout ------------------------------------------------------------------------------------------
create or replace function public.initialize_checkout(p_package uuid, p_subjects uuid[] default null)
returns table (payment_id uuid, reference text, amount_kobo integer, email text)
language plpgsql security definer set search_path = public as $$
declare
  st students; pk packages; v_subjects uuid[]; v_base integer; v_disc integer; v_total integer;
  v_id uuid; v_ref text;
begin
  select * into st from students where user_id = auth.uid();
  if not found or st.verification_status <> 'verified' then raise exception 'not verified'; end if;

  select * into pk from packages where id = p_package and is_available;
  if not found then raise exception 'unavailable'; end if;
  if pk.carryover_only and not st.is_carryover then raise exception 'not eligible'; end if;
  if not st.is_carryover and pk.levels is not null and (st.level is null or not (st.level = any (pk.levels))) then
    raise exception 'not eligible';
  end if;

  if pk.pricing = 'fixed' then
    select coalesce(array_agg(subject_id), '{}') into v_subjects from package_subjects where package_id = pk.id;
  else
    select coalesce(array_agg(distinct s), '{}') into v_subjects from unnest(coalesce(p_subjects, '{}')) s;
    if exists (select 1 from unnest(v_subjects) s
                where not exists (select 1 from package_subjects ps where ps.package_id = pk.id and ps.subject_id = s)) then
      raise exception 'subject not in package';
    end if;
  end if;
  if cardinality(v_subjects) = 0 then raise exception 'no subjects'; end if;

  if exists (select 1 from unnest(v_subjects) s
              where not exists (select 1 from subjects sj where sj.id = s and sj.is_available)
                 or not exists (select 1 from subject_registrations r
                                 where r.student_id = auth.uid() and r.subject_id = s and r.status = 'approved')) then
    raise exception 'not registered';
  end if;

  v_base := case when pk.pricing = 'fixed' then pk.price_kobo else pk.price_kobo * cardinality(v_subjects) end;
  v_disc := (v_base * pk.discount_percent) / 100;
  v_total := v_base - v_disc;
  if v_total <= 0 then raise exception 'invalid amount'; end if;

  v_ref := 'FPT-' || encode(extensions.gen_random_bytes(9), 'hex');
  insert into payments (student_id, package_id, reference, base_kobo, discount_kobo, amount_kobo,
                        package_name, subject_ids, duration_days)
  values (auth.uid(), pk.id, v_ref, v_base, v_disc, v_total, pk.name, v_subjects, pk.duration_days)
  returning id into v_id;

  return query select v_id, v_ref, v_total, (select p.email from profiles p where p.id = auth.uid());
end $$;

-- Payment confirmation: callable only by the server (service role), never by a signed-in user --
create or replace function public.finalize_payment(
  p_reference text, p_gateway_status text, p_amount_kobo integer, p_currency text, p_paid_at timestamptz
) returns text
language plpgsql security definer set search_path = public as $$
declare pay payments; s uuid; v_start timestamptz; v_receipt text;
begin
  select * into pay from payments where reference = p_reference for update;
  if not found then return 'unknown'; end if;
  if pay.status = 'succeeded' then return 'already'; end if;

  if p_gateway_status <> 'success' then
    if pay.status = 'pending' then
      update payments set status = 'failed', failure_reason = left('gateway status ' || coalesce(p_gateway_status, 'unknown'), 200)
       where id = pay.id;
    end if;
    return 'failed';
  end if;

  if p_amount_kobo is distinct from pay.amount_kobo or upper(coalesce(p_currency, '')) <> pay.currency then
    update payments set status = 'failed', failure_reason = 'amount or currency mismatch' where id = pay.id;
    insert into audit_logs (action, entity_type, entity_id, metadata)
    values ('payment.mismatch', 'payment', pay.id::text,
            jsonb_build_object('expected', pay.amount_kobo, 'received', p_amount_kobo, 'currency', p_currency));
    return 'mismatch';
  end if;

  update payments set status = 'succeeded', paid_at = coalesce(p_paid_at, now()), failure_reason = null where id = pay.id;

  foreach s in array pay.subject_ids loop
    select greatest(now(), coalesce(max(ends_at), now())) into v_start
      from subscriptions where student_id = pay.student_id and subject_id = s;
    insert into subscriptions (student_id, subject_id, payment_id, starts_at, ends_at)
    values (pay.student_id, s, pay.id, v_start, v_start + make_interval(days => pay.duration_days))
    on conflict (payment_id, subject_id) do nothing;
  end loop;

  v_receipt := 'RCP-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('receipt_seq')::text, 6, '0');
  insert into receipts (payment_id, receipt_no) values (pay.id, v_receipt) on conflict (payment_id) do nothing;

  insert into audit_logs (action, entity_type, entity_id, metadata)
  values ('payment.succeeded', 'payment', pay.id::text,
          jsonb_build_object('reference', pay.reference, 'amount_kobo', pay.amount_kobo, 'subjects', pay.subject_ids));
  return 'succeeded';
end $$;

create or replace function public.abandon_stale_payments(p_hours integer default 24) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update payments set status = 'abandoned'
   where status = 'pending' and created_at < now() - make_interval(hours => p_hours);
  get diagnostics n = row_count;
  return n;
end $$;

-- Refunds ------------------------------------------------------------------------------------------------
create or replace function public.request_refund(p_payment uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pay payments; v_id uuid;
begin
  select * into pay from payments where id = p_payment and student_id = auth.uid();
  if not found then raise exception 'not found'; end if;
  if pay.status <> 'succeeded' then raise exception 'not paid'; end if;
  if pay.paid_at < now() - make_interval(days => setting_int('refund.window_days', 7)) then
    raise exception 'window passed';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'reason required'; end if;
  begin
    insert into refund_requests (payment_id, student_id, reason) values (pay.id, auth.uid(), trim(p_reason))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already requested';
  end;
  return v_id;
end $$;

create or replace function public.decide_refund(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r refund_requests;
begin
  if not has_permission('refunds.process') then raise exception 'forbidden'; end if;
  select * into r from refund_requests where id = p_id for update;
  if not found or r.status <> 'requested' then raise exception 'not requested'; end if;
  if not p_approve and length(trim(coalesce(p_note, ''))) = 0 then raise exception 'reason required'; end if;
  update refund_requests
     set status = case when p_approve then 'approved'::refund_status else 'rejected'::refund_status end,
         reviewed_by = auth.uid(), review_note = p_note
   where id = p_id;
end $$;

-- Staff call this after the gateway call; the webhook path calls it with the service role.
create or replace function public.settle_refund(p_id uuid, p_result text, p_gateway_ref text default null, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare r refund_requests;
begin
  if auth.uid() is not null and not has_permission('refunds.process') then raise exception 'forbidden'; end if;
  if p_result not in ('processing', 'processed', 'failed') then raise exception 'bad result'; end if;
  select * into r from refund_requests where id = p_id for update;
  if not found or r.status not in ('approved', 'processing', 'failed') then raise exception 'not settleable'; end if;
  update refund_requests
     set status = p_result::refund_status,
         gateway_ref = coalesce(p_gateway_ref, gateway_ref),
         review_note = coalesce(p_note, review_note)
   where id = p_id;
  if p_result = 'processed' then
    update subscriptions set ends_at = least(ends_at, now()) where payment_id = r.payment_id;
  end if;
end $$;

-- book_session now also requires an active subscription -----------------------------------------------------
create or replace function public.book_session(p_session uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  s tutorial_sessions; st students; b session_bookings;
  v_exists boolean; v_booked integer; v_status booking_status;
begin
  select * into st from students where user_id = auth.uid();
  if not found or st.verification_status <> 'verified' then raise exception 'not verified'; end if;
  select * into s from tutorial_sessions where id = p_session for update;
  if not found or s.status <> 'approved' then raise exception 'unavailable'; end if;
  if s.starts_at <= now() then raise exception 'started'; end if;
  if not exists (select 1 from subject_registrations
                  where student_id = auth.uid() and subject_id = s.subject_id and status = 'approved') then
    raise exception 'not registered';
  end if;
  if not has_subject_access(auth.uid(), s.subject_id) then raise exception 'subscription required'; end if;

  select * into b from session_bookings where session_id = p_session and student_id = auth.uid() for update;
  v_exists := found;
  if v_exists and b.status in ('booked', 'waitlisted') then raise exception 'already booked'; end if;

  select count(*) into v_booked from session_bookings where session_id = p_session and status = 'booked';
  v_status := case when v_booked < s.capacity then 'booked' else 'waitlisted' end;

  if v_exists then
    update session_bookings set status = v_status where id = b.id;
  else
    insert into session_bookings (session_id, student_id, status) values (p_session, auth.uid(), v_status);
  end if;
  return v_status::text;
end $$;

-- Grants ----------------------------------------------------------------------------------------------------------
revoke execute on function
  public.initialize_checkout(uuid, uuid[]), public.finalize_payment(text, text, integer, text, timestamptz),
  public.abandon_stale_payments(integer), public.request_refund(uuid, text),
  public.decide_refund(uuid, boolean, text), public.settle_refund(uuid, text, text, text)
from public, anon, authenticated;
grant execute on function public.initialize_checkout(uuid, uuid[]), public.request_refund(uuid, text),
  public.decide_refund(uuid, boolean, text), public.settle_refund(uuid, text, text, text) to authenticated;
grant execute on function public.finalize_payment(text, text, integer, text, timestamptz),
  public.abandon_stale_payments(integer), public.settle_refund(uuid, text, text, text) to service_role;

-- RLS ----------------------------------------------------------------------------------------------------------------
alter table public.packages         enable row level security;
alter table public.package_subjects enable row level security;
alter table public.payments         enable row level security;
alter table public.subscriptions    enable row level security;
alter table public.receipts         enable row level security;
alter table public.webhook_events   enable row level security;
alter table public.payment_disputes enable row level security;
alter table public.refund_requests  enable row level security;

revoke all on public.payments, public.subscriptions, public.receipts, public.webhook_events,
  public.payment_disputes, public.refund_requests from anon;
revoke all on public.webhook_events from authenticated;
revoke insert, update, delete on public.payments, public.subscriptions, public.receipts,
  public.payment_disputes, public.refund_requests from authenticated;
revoke insert, update, delete on public.package_subjects from anon;
revoke insert, update, delete on public.packages from anon;

-- Prices are shown on the public homepage, so available packages are readable without signing in.
grant select on public.packages, public.package_subjects to anon;
create policy packages_select on public.packages for select to anon, authenticated
  using (is_available or public.has_permission('billing.manage'));
create policy packages_manage on public.packages for all to authenticated
  using (public.has_permission('billing.manage')) with check (public.has_permission('billing.manage'));

create policy package_subjects_select on public.package_subjects for select to anon, authenticated
  using (exists (select 1 from public.packages p where p.id = package_id
                  and (p.is_available or public.has_permission('billing.manage'))));
create policy package_subjects_manage on public.package_subjects for all to authenticated
  using (public.has_permission('billing.manage')) with check (public.has_permission('billing.manage'));

create policy payments_select on public.payments for select to authenticated
  using (student_id = auth.uid() or public.has_permission('billing.manage') or public.has_permission('refunds.process'));
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (student_id = auth.uid() or public.has_permission('billing.manage'));
create policy receipts_select on public.receipts for select to authenticated
  using (exists (select 1 from public.payments p where p.id = payment_id
                  and (p.student_id = auth.uid() or public.has_permission('billing.manage'))));
create policy refunds_select on public.refund_requests for select to authenticated
  using (student_id = auth.uid() or public.has_permission('refunds.process') or public.has_permission('billing.manage'));
create policy disputes_select on public.payment_disputes for select to authenticated
  using (public.has_permission('refunds.process') or public.has_permission('billing.manage'));
