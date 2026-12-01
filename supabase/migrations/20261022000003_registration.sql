-- Generic audit trigger for admin-edited tables ------------------------------
create or replace function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare rec jsonb;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), tg_table_name || '.' || lower(tg_op), tg_table_name,
          coalesce(rec ->> 'id', rec ->> 'user_id'),
          jsonb_build_object('row', rec));
  return coalesce(new, old);
end $$;

create trigger subjects_audit after insert or update or delete on public.subjects
for each row execute function public.audit_row_change();

-- Registration windows ------------------------------------------------------
create table public.registration_periods (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  subject_id uuid references public.subjects(id) on delete cascade, -- null = all subjects
  level smallint,                                                    -- null = all levels
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  late_closes_at timestamptz,
  late_fee_kobo integer not null default 0 check (late_fee_kobo >= 0),
  created_at timestamptz not null default now(),
  check (closes_at > opens_at),
  check (late_closes_at is null or late_closes_at > closes_at)
);
create trigger registration_periods_audit after insert or update or delete on public.registration_periods
for each row execute function public.audit_row_change();

create table public.registration_extensions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(user_id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  extended_until timestamptz not null,
  reason text not null,
  granted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (student_id, subject_id)
);
create trigger registration_extensions_audit after insert or update or delete on public.registration_extensions
for each row execute function public.audit_row_change();

-- Registrations ---------------------------------------------------------------
create type public.registration_status as enum ('pending', 'approved', 'rejected', 'withdrawn');

create table public.subject_registrations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(user_id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  status public.registration_status not null,
  is_late boolean not null default false,
  decision_reason text,
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, subject_id)
);
create index on public.subject_registrations (status);
create index on public.subject_registrations (subject_id);
create trigger subject_registrations_updated_at before update on public.subject_registrations
for each row execute function public.set_updated_at();

create table public.registration_events (
  id bigint generated always as identity primary key,
  registration_id uuid not null references public.subject_registrations(id) on delete cascade,
  from_status public.registration_status,
  to_status public.registration_status not null,
  reason text,
  actor_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.registration_events (registration_id, created_at desc);

-- Rules live in one function so the window and eligibility checks cannot drift.
create or replace function public.register_subject(p_subject uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  s students; subj subjects; existing subject_registrations;
  win registration_periods; ext registration_extensions;
  v_late boolean := false; v_status registration_status; v_id uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into s from students where user_id = auth.uid();
  if not found or s.verification_status <> 'verified' then raise exception 'not verified'; end if;

  select * into subj from subjects where id = p_subject;
  if not found or not subj.is_available then raise exception 'subject unavailable'; end if;
  if not s.is_carryover then
    if s.level is null or not (s.level = any (subj.levels)) then raise exception 'not eligible'; end if;
  end if;

  select * into ext from registration_extensions
   where student_id = auth.uid() and subject_id = p_subject and extended_until > now();

  if ext.id is null then
    select * into win from registration_periods rp
     where (rp.subject_id is null or rp.subject_id = p_subject)
       and (rp.level is null or rp.level = s.level or s.is_carryover)
       and now() >= rp.opens_at
       and now() < coalesce(rp.late_closes_at, rp.closes_at)
     order by (rp.subject_id is null), rp.closes_at desc limit 1;
    if not found then raise exception 'window closed'; end if;
    v_late := now() >= win.closes_at;
  else
    v_late := true;
  end if;

  v_status := case when subj.requires_approval or v_late then 'pending' else 'approved' end;

  select * into existing from subject_registrations
   where student_id = auth.uid() and subject_id = p_subject for update;
  if found then
    if existing.status in ('pending', 'approved') then raise exception 'already registered'; end if;
    update subject_registrations
       set status = v_status, is_late = v_late, decision_reason = null, decided_by = null, decided_at = null
     where id = existing.id returning id into v_id;
    insert into registration_events (registration_id, from_status, to_status, actor_id)
    values (v_id, existing.status, v_status, auth.uid());
  else
    insert into subject_registrations (student_id, subject_id, status, is_late)
    values (auth.uid(), p_subject, v_status, v_late) returning id into v_id;
    insert into registration_events (registration_id, to_status, actor_id)
    values (v_id, v_status, auth.uid());
  end if;
  perform write_audit('registration.created', 'subject_registration', v_id::text,
                      jsonb_build_object('subject', p_subject, 'status', v_status, 'late', v_late));
  return v_status::text;
end $$;

create or replace function public.withdraw_subject(p_subject uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r subject_registrations;
begin
  select * into r from subject_registrations
   where student_id = auth.uid() and subject_id = p_subject for update;
  if not found or r.status not in ('pending', 'approved') then raise exception 'nothing to withdraw'; end if;
  update subject_registrations set status = 'withdrawn' where id = r.id;
  insert into registration_events (registration_id, from_status, to_status, actor_id)
  values (r.id, r.status, 'withdrawn', auth.uid());
  perform write_audit('registration.withdrawn', 'subject_registration', r.id::text, '{}'::jsonb);
end $$;

create or replace function public.decide_registration(p_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare r subject_registrations; v_new registration_status;
begin
  if not has_permission('registrations.approve') then raise exception 'forbidden'; end if;
  select * into r from subject_registrations where id = p_id for update;
  if not found then raise exception 'not found'; end if;
  if r.status <> 'pending' then raise exception 'not pending'; end if;
  if not p_approve and length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'reason required'; end if;
  v_new := case when p_approve then 'approved' else 'rejected' end;
  update subject_registrations
     set status = v_new, decision_reason = p_reason, decided_by = auth.uid(), decided_at = now()
   where id = p_id;
  insert into registration_events (registration_id, from_status, to_status, reason, actor_id)
  values (p_id, r.status, v_new, p_reason, auth.uid());
  perform write_audit('registration.' || v_new::text, 'subject_registration', p_id::text,
                      jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.grant_extension(p_student uuid, p_subject uuid, p_until timestamptz, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('registrations.approve') then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'reason required'; end if;
  if p_until <= now() then raise exception 'must be in the future'; end if;
  insert into registration_extensions (student_id, subject_id, extended_until, reason, granted_by)
  values (p_student, p_subject, p_until, p_reason, auth.uid())
  on conflict (student_id, subject_id)
  do update set extended_until = excluded.extended_until, reason = excluded.reason, granted_by = auth.uid();
end $$;

revoke execute on function public.register_subject(uuid), public.withdraw_subject(uuid),
  public.decide_registration(uuid, boolean, text),
  public.grant_extension(uuid, uuid, timestamptz, text) from public, anon;
grant execute on function public.register_subject(uuid), public.withdraw_subject(uuid),
  public.decide_registration(uuid, boolean, text),
  public.grant_extension(uuid, uuid, timestamptz, text) to authenticated;

-- RLS ---------------------------------------------------------------------------
alter table public.registration_periods    enable row level security;
alter table public.registration_extensions enable row level security;
alter table public.subject_registrations   enable row level security;
alter table public.registration_events     enable row level security;
revoke all on public.registration_periods, public.registration_extensions,
              public.subject_registrations, public.registration_events from anon;
revoke insert, update, delete on public.subject_registrations, public.registration_events,
                                 public.registration_extensions from authenticated;

create policy periods_select on public.registration_periods for select to authenticated using (true);
create policy periods_manage on public.registration_periods for all to authenticated
  using (public.has_permission('subjects.manage')) with check (public.has_permission('subjects.manage'));

create policy extensions_select on public.registration_extensions for select to authenticated
  using (student_id = auth.uid() or public.has_permission('registrations.approve'));

create policy registrations_select on public.subject_registrations for select to authenticated
  using (student_id = auth.uid() or public.has_permission('records.view')
         or public.has_permission('registrations.approve'));

create policy reg_events_select on public.registration_events for select to authenticated
  using (exists (select 1 from subject_registrations r
                  where r.id = registration_id
                    and (r.student_id = auth.uid() or public.has_permission('records.view'))));
