create type public.verification_status as enum
  ('registered', 'pending_verification', 'verified', 'rejected');

create table public.matric_registry (
  matric_no text primary key,
  full_name text,
  level smallint,
  department text,
  programme text,
  claimed_by uuid unique references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.students (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  matric_no text unique,
  level smallint,
  department text,
  programme text,
  is_carryover boolean not null default false,
  verification_status public.verification_status not null default 'registered',
  verification_reason text,
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.students (verification_status);

create trigger students_updated_at before update on public.students
for each row execute function public.set_updated_at();

create table public.verification_events (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students(user_id) on delete cascade,
  from_status public.verification_status,
  to_status public.verification_status not null,
  reason text,
  actor_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.verification_events (student_id, created_at desc);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  levels smallint[] not null default '{100}',
  is_available boolean not null default true,
  requires_approval boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger subjects_updated_at before update on public.subjects
for each row execute function public.set_updated_at();

-- Codes are placeholders that administrators can edit.
insert into public.subjects (code, name) values
  ('MTH', 'Mathematics'), ('BIO', 'Biology'), ('CHM', 'Chemistry'),
  ('PHY', 'Physics'), ('COS', 'COS');

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name');
  insert into user_roles (user_id, role_id)
  select new.id, id from roles where key = 'student';
  insert into students (user_id) values (new.id);
  return new;
end $$;

-- Verification workflow: the only path that changes verification_status ---

create or replace function public.submit_verification(p_matric text) returns void
language plpgsql security definer set search_path = public as $$
declare s students;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into s from students where user_id = auth.uid() for update;
  if not found then raise exception 'no student record'; end if;
  if s.verification_status in ('verified', 'pending_verification') then
    raise exception 'verification already %', s.verification_status;
  end if;
  if length(trim(coalesce(p_matric, ''))) < 3 then raise exception 'invalid matric number'; end if;

  update students
     set matric_no = upper(trim(p_matric)),
         verification_status = 'pending_verification',
         verification_reason = null
   where user_id = auth.uid();

  insert into verification_events (student_id, from_status, to_status, actor_id)
  values (auth.uid(), s.verification_status, 'pending_verification', auth.uid());
  perform write_audit('verification.submitted', 'student', auth.uid()::text, '{}'::jsonb);
end $$;

create or replace function public.review_verification(
  p_student uuid, p_approve boolean, p_reason text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare s students; new_status verification_status;
begin
  if not has_permission('verification.review') then raise exception 'forbidden'; end if;
  select * into s from students where user_id = p_student for update;
  if not found then raise exception 'student not found'; end if;
  if s.verification_status <> 'pending_verification' then raise exception 'not pending'; end if;
  if not p_approve and length(trim(coalesce(p_reason, ''))) = 0 then
    raise exception 'reason required when rejecting';
  end if;

  new_status := case when p_approve then 'verified' else 'rejected' end;
  update students
     set verification_status = new_status,
         verification_reason = p_reason,
         verified_by = auth.uid(),
         verified_at = case when p_approve then now() else null end
   where user_id = p_student;

  if p_approve then
    update matric_registry set claimed_by = p_student
     where matric_no = s.matric_no and claimed_by is null;
  end if;

  insert into verification_events (student_id, from_status, to_status, reason, actor_id)
  values (p_student, s.verification_status, new_status, p_reason, auth.uid());
  perform write_audit('verification.' || new_status::text, 'student', p_student::text,
                      jsonb_build_object('reason', p_reason));
end $$;

revoke execute on function public.submit_verification(text) from public, anon;
revoke execute on function public.review_verification(uuid, boolean, text) from public, anon;
grant execute on function public.submit_verification(text) to authenticated;
grant execute on function public.review_verification(uuid, boolean, text) to authenticated;

-- RLS -------------------------------------------------------------------

alter table public.matric_registry     enable row level security;
alter table public.students            enable row level security;
alter table public.verification_events enable row level security;
alter table public.subjects            enable row level security;

revoke all on public.matric_registry, public.students, public.verification_events from anon;

-- Students edit only these columns. Status and matric go through the RPCs.
revoke insert, update, delete on public.students from authenticated;
grant update (level, department, programme, is_carryover) on public.students to authenticated;
revoke insert, update, delete on public.verification_events from authenticated;

create policy students_select on public.students for select to authenticated
  using (user_id = auth.uid() or public.has_permission('records.view'));
create policy students_update_own on public.students for update to authenticated
  using (user_id = auth.uid() and verification_status <> 'verified')
  with check (user_id = auth.uid());

create policy vevents_select on public.verification_events for select to authenticated
  using (student_id = auth.uid() or public.has_permission('records.view'));

-- Students cannot read the registry, which prevents matric number enumeration.
create policy registry_staff on public.matric_registry for all to authenticated
  using (public.has_permission('records.write'))
  with check (public.has_permission('records.write'));

-- The public homepage lists available subjects.
grant select on public.subjects to anon;
create policy subjects_select on public.subjects for select to anon, authenticated
  using (is_available or public.has_permission('subjects.manage'));
create policy subjects_manage on public.subjects for all to authenticated
  using (public.has_permission('subjects.manage'))
  with check (public.has_permission('subjects.manage'));

insert into public.students (user_id)
select p.id from public.profiles p
join public.user_roles ur on ur.user_id = p.id
join public.roles r on r.id = ur.role_id and r.key = 'student'
on conflict do nothing;
