create extension if not exists btree_gist with schema extensions;

-- Settings: institutional values live in the database, not in code -------------
create table public.settings (
  key text primary key,
  value jsonb not null,
  description text
);
alter table public.settings enable row level security;
revoke all on public.settings from anon;
revoke insert, update, delete on public.settings from authenticated;
create policy settings_select on public.settings for select to authenticated using (true);
create policy settings_manage on public.settings for all to authenticated
  using (public.has_permission('admin.actions')) with check (public.has_permission('admin.actions'));
grant insert, update, delete on public.settings to authenticated;

insert into public.settings (key, value, description) values
  ('booking.cancel_cutoff_minutes', '120', 'Students cannot cancel a booking this close to the start'),
  ('attendance.checkin_open_minutes_before', '15', 'Check-in opens this long before a session starts'),
  ('attendance.late_after_minutes', '15', 'Check-ins after this many minutes are marked late'),
  ('attendance.max_failed_codes', '5', 'Wrong check-in codes allowed per student per session'),
  ('id.token_minutes', '30', 'Lifetime of a digital ID QR token');

create or replace function public.setting_int(k text, d integer) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::integer from settings where key = k), d);
$$;

insert into public.permissions (key, description) values ('ids.verify', 'Verify student ID cards');
insert into public.role_permissions (role_id, permission_key)
select r.id, 'ids.verify' from public.roles r
where r.key in ('tutor', 'records_officer', 'support_agent');

-- Tutors -----------------------------------------------------------------------
create table public.tutor_subjects (
  tutor_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  primary key (tutor_id, subject_id)
);

create or replace function public.make_tutor(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  select id into v_user from profiles where lower(email) = lower(trim(p_email)) and is_active;
  if v_user is null then raise exception 'no account'; end if;
  if exists (select 1 from subject_registrations where student_id = v_user)
     or exists (select 1 from session_bookings where student_id = v_user) then
    raise exception 'has student activity';
  end if;
  delete from user_roles where user_id = v_user and role_id = (select id from roles where key = 'student');
  delete from students where user_id = v_user;
  insert into user_roles (user_id, role_id, granted_by)
  select v_user, id, auth.uid() from roles where key = 'tutor' on conflict do nothing;
  perform write_audit('tutor.created', 'profile', v_user::text, '{}'::jsonb);
end $$;

create or replace function public.remove_tutor(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  if exists (select 1 from tutorial_sessions where tutor_id = p_user and status = 'approved' and ends_at > now()) then
    raise exception 'has upcoming sessions';
  end if;
  delete from user_roles where user_id = p_user and role_id = (select id from roles where key = 'tutor');
  delete from tutor_subjects where tutor_id = p_user;
  perform write_audit('tutor.removed', 'profile', p_user::text, '{}'::jsonb);
end $$;

-- Sessions ---------------------------------------------------------------------
create type public.session_mode as enum ('physical', 'online');
create type public.session_status as enum ('proposed', 'approved', 'rejected', 'cancelled');

create table public.tutorial_sessions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  tutor_id uuid not null references public.profiles(id),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  mode public.session_mode not null,
  venue text,
  meeting_url text,
  capacity integer not null check (capacity > 0),
  is_compulsory boolean not null default false,
  status public.session_status not null default 'proposed',
  decision_reason text,
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- Conflict detection is enforced by the database for approved sessions.
  constraint no_tutor_overlap exclude using gist
    (tutor_id with =, tstzrange(starts_at, ends_at) with &&) where (status = 'approved'),
  constraint no_venue_overlap exclude using gist
    ((lower(venue)) with =, tstzrange(starts_at, ends_at) with &&) where (status = 'approved' and venue is not null)
);
create index on public.tutorial_sessions (status, starts_at);
create index on public.tutorial_sessions (tutor_id);
create trigger tutorial_sessions_updated_at before update on public.tutorial_sessions
for each row execute function public.set_updated_at();
create trigger tutorial_sessions_audit after insert or update or delete on public.tutorial_sessions
for each row execute function public.audit_row_change();

create or replace function public.is_session_tutor(p_session uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tutorial_sessions where id = p_session and tutor_id = auth.uid());
$$;

create or replace function public.propose_session(
  p_subject uuid, p_title text, p_starts timestamptz, p_ends timestamptz,
  p_mode public.session_mode, p_venue text, p_url text, p_capacity integer, p_compulsory boolean
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not has_role('tutor') then raise exception 'forbidden'; end if;
  if not exists (select 1 from tutor_subjects where tutor_id = auth.uid() and subject_id = p_subject) then
    raise exception 'subject not assigned';
  end if;
  if p_starts <= now() then raise exception 'must be in the future'; end if;
  if p_ends <= p_starts then raise exception 'invalid times'; end if;
  insert into tutorial_sessions (subject_id, tutor_id, title, starts_at, ends_at, mode, venue, meeting_url,
                                 capacity, is_compulsory, created_by)
  values (p_subject, auth.uid(), trim(p_title), p_starts, p_ends, p_mode,
          nullif(trim(p_venue), ''), nullif(trim(p_url), ''), p_capacity, p_compulsory, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.decide_session(
  p_id uuid, p_approve boolean, p_reason text default null, p_venue text default null, p_url text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare s tutorial_sessions; v_venue text; v_url text;
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  select * into s from tutorial_sessions where id = p_id for update;
  if not found then raise exception 'not found'; end if;
  if s.status <> 'proposed' then raise exception 'not proposed'; end if;

  if not p_approve then
    if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'reason required'; end if;
    update tutorial_sessions set status = 'rejected', decision_reason = p_reason,
           decided_by = auth.uid(), decided_at = now() where id = p_id;
    return;
  end if;

  v_venue := coalesce(nullif(trim(p_venue), ''), s.venue);
  v_url := coalesce(nullif(trim(p_url), ''), s.meeting_url);
  if s.mode = 'physical' and v_venue is null then raise exception 'venue required'; end if;
  if s.mode = 'online' and v_url is null then raise exception 'link required'; end if;
  if s.starts_at <= now() then raise exception 'already started'; end if;

  begin
    update tutorial_sessions set status = 'approved', venue = v_venue, meeting_url = v_url,
           decision_reason = null, decided_by = auth.uid(), decided_at = now() where id = p_id;
  exception when exclusion_violation then
    raise exception 'conflict';
  end;

  if s.is_compulsory then
    insert into session_bookings (session_id, student_id, status, enrolled_by_rule)
    select p_id, r.student_id, 'booked', true
      from subject_registrations r where r.subject_id = s.subject_id and r.status = 'approved'
    on conflict (session_id, student_id) do nothing;
  end if;
end $$;

create or replace function public.reschedule_session(
  p_id uuid, p_starts timestamptz, p_ends timestamptz, p_venue text, p_url text
) returns void
language plpgsql security definer set search_path = public as $$
declare s tutorial_sessions;
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  select * into s from tutorial_sessions where id = p_id for update;
  if not found or s.status not in ('proposed', 'approved') then raise exception 'not editable'; end if;
  if p_ends <= p_starts then raise exception 'invalid times'; end if;
  begin
    update tutorial_sessions
       set starts_at = p_starts, ends_at = p_ends,
           venue = coalesce(nullif(trim(p_venue), ''), venue),
           meeting_url = coalesce(nullif(trim(p_url), ''), meeting_url)
     where id = p_id;
  exception when exclusion_violation then
    raise exception 'conflict';
  end;
end $$;

create or replace function public.cancel_session(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare s tutorial_sessions;
begin
  if not (has_permission('tutors.manage') or is_session_tutor(p_id)) then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'reason required'; end if;
  select * into s from tutorial_sessions where id = p_id for update;
  if not found or s.status not in ('proposed', 'approved') then raise exception 'not cancellable'; end if;
  update tutorial_sessions set status = 'cancelled', decision_reason = p_reason,
         decided_by = auth.uid(), decided_at = now() where id = p_id;
end $$;

-- Bookings and waitlists -------------------------------------------------------
create type public.booking_status as enum ('booked', 'waitlisted', 'cancelled');

create table public.session_bookings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.tutorial_sessions(id) on delete cascade,
  student_id uuid not null references public.students(user_id) on delete cascade,
  status public.booking_status not null,
  enrolled_by_rule boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, student_id)
);
create index on public.session_bookings (session_id, status, created_at);
create trigger session_bookings_updated_at before update on public.session_bookings
for each row execute function public.set_updated_at();

create or replace function public.book_session(p_session uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  s tutorial_sessions; st students; b session_bookings;
  v_exists boolean; v_booked integer; v_status booking_status;
begin
  select * into st from students where user_id = auth.uid();
  if not found or st.verification_status <> 'verified' then raise exception 'not verified'; end if;
  select * into s from tutorial_sessions where id = p_session for update;  -- serialises capacity checks
  if not found or s.status <> 'approved' then raise exception 'unavailable'; end if;
  if s.starts_at <= now() then raise exception 'started'; end if;
  if not exists (select 1 from subject_registrations
                  where student_id = auth.uid() and subject_id = s.subject_id and status = 'approved') then
    raise exception 'not registered';
  end if;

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

create or replace function public.cancel_booking(p_session uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s tutorial_sessions; b session_bookings;
begin
  select * into s from tutorial_sessions where id = p_session for update;
  select * into b from session_bookings where session_id = p_session and student_id = auth.uid() for update;
  if not found or b.status not in ('booked', 'waitlisted') then raise exception 'nothing to cancel'; end if;
  if b.enrolled_by_rule then raise exception 'compulsory'; end if;
  if b.status = 'booked'
     and now() > s.starts_at - make_interval(mins => setting_int('booking.cancel_cutoff_minutes', 120)) then
    raise exception 'too late';
  end if;
  update session_bookings set status = 'cancelled' where id = b.id;
  if b.status = 'booked' then
    update session_bookings set status = 'booked'
     where id = (select id from session_bookings
                  where session_id = p_session and status = 'waitlisted'
                  order by created_at limit 1 for update skip locked);
  end if;
end $$;

-- Attendance -------------------------------------------------------------------
create type public.attendance_status as enum ('present', 'late', 'absent', 'excused');

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.tutorial_sessions(id) on delete cascade,
  student_id uuid not null references public.students(user_id) on delete cascade,
  status public.attendance_status not null,
  source text not null check (source in ('manual', 'checkin')),
  checked_in_at timestamptz,
  marked_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, student_id)   -- duplicate check-ins are impossible
);
create trigger attendance_records_updated_at before update on public.attendance_records
for each row execute function public.set_updated_at();

create table public.attendance_corrections (
  id bigint generated always as identity primary key,
  record_id uuid not null references public.attendance_records(id) on delete cascade,
  from_status public.attendance_status not null,
  to_status public.attendance_status not null,
  reason text not null,
  actor_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.session_checkin_codes (
  session_id uuid primary key references public.tutorial_sessions(id) on delete cascade,
  code text not null,
  rotated_at timestamptz not null default now()
);
create table public.checkin_attempts (
  session_id uuid not null references public.tutorial_sessions(id) on delete cascade,
  student_id uuid not null references public.students(user_id) on delete cascade,
  failed integer not null default 0,
  primary key (session_id, student_id)
);

create or replace function public.open_checkin(p_session uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not (has_permission('tutors.manage') or is_session_tutor(p_session)) then raise exception 'forbidden'; end if;
  if not exists (select 1 from tutorial_sessions where id = p_session and status = 'approved') then
    raise exception 'unavailable';
  end if;
  v_code := lpad((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
  insert into session_checkin_codes (session_id, code) values (p_session, v_code)
  on conflict (session_id) do update set code = excluded.code, rotated_at = now();
  return v_code;
end $$;

create or replace function public.get_checkin_code(p_session uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_code text;
begin
  if not (has_permission('tutors.manage') or is_session_tutor(p_session)) then raise exception 'forbidden'; end if;
  select code into v_code from session_checkin_codes where session_id = p_session;
  return v_code;
end $$;

-- Returns a status string instead of raising, so failed attempts are kept.
create or replace function public.check_in(p_session uuid, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  s tutorial_sessions; c session_checkin_codes; v_failed integer;
  v_max integer := setting_int('attendance.max_failed_codes', 5);
  v_open integer := setting_int('attendance.checkin_open_minutes_before', 15);
  v_late integer := setting_int('attendance.late_after_minutes', 15);
  v_status attendance_status;
begin
  if auth.uid() is null then return 'unavailable'; end if;
  select * into s from tutorial_sessions where id = p_session and status = 'approved';
  if not found then return 'unavailable'; end if;
  if not exists (select 1 from session_bookings
                  where session_id = p_session and student_id = auth.uid() and status = 'booked') then
    return 'not_booked';
  end if;
  if now() < s.starts_at - make_interval(mins => v_open) or now() > s.ends_at then return 'window_closed'; end if;
  if exists (select 1 from attendance_records where session_id = p_session and student_id = auth.uid()) then
    return 'already';
  end if;
  select failed into v_failed from checkin_attempts where session_id = p_session and student_id = auth.uid();
  if coalesce(v_failed, 0) >= v_max then return 'locked'; end if;
  select * into c from session_checkin_codes where session_id = p_session;
  if not found then return 'not_open'; end if;
  if c.code <> trim(coalesce(p_code, '')) then
    insert into checkin_attempts (session_id, student_id, failed) values (p_session, auth.uid(), 1)
    on conflict (session_id, student_id) do update set failed = checkin_attempts.failed + 1;
    return 'bad_code';
  end if;
  v_status := case when now() > s.starts_at + make_interval(mins => v_late) then 'late' else 'present' end;
  insert into attendance_records (session_id, student_id, status, source, checked_in_at, marked_by)
  values (p_session, auth.uid(), v_status, 'checkin', now(), auth.uid())
  on conflict (session_id, student_id) do nothing;
  return v_status::text;
end $$;

create or replace function public.mark_attendance(
  p_session uuid, p_student uuid, p_status public.attendance_status, p_reason text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare r attendance_records;
begin
  if not (has_permission('tutors.manage') or is_session_tutor(p_session)) then raise exception 'forbidden'; end if;
  if not exists (select 1 from session_bookings
                  where session_id = p_session and student_id = p_student and status = 'booked') then
    raise exception 'not booked';
  end if;
  select * into r from attendance_records where session_id = p_session and student_id = p_student for update;
  if found then
    if r.status = p_status then return; end if;
    if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'reason required'; end if;
    insert into attendance_corrections (record_id, from_status, to_status, reason, actor_id)
    values (r.id, r.status, p_status, p_reason, auth.uid());
    update attendance_records set status = p_status, marked_by = auth.uid() where id = r.id;
    perform write_audit('attendance.corrected', 'attendance_record', r.id::text,
                        jsonb_build_object('from', r.status, 'to', p_status, 'reason', p_reason));
  else
    insert into attendance_records (session_id, student_id, status, source, marked_by)
    values (p_session, p_student, p_status, 'manual', auth.uid());
  end if;
end $$;

create or replace function public.session_roster(p_session uuid)
returns table (student_id uuid, full_name text, matric_no text, booking_status public.booking_status, attendance public.attendance_status)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (has_permission('tutors.manage') or is_session_tutor(p_session)) then raise exception 'forbidden'; end if;
  return query
    select b.student_id, p.full_name, st.matric_no, b.status, a.status
      from session_bookings b
      join students st on st.user_id = b.student_id
      join profiles p on p.id = b.student_id
      left join attendance_records a on a.session_id = b.session_id and a.student_id = b.student_id
     where b.session_id = p_session and b.status in ('booked', 'waitlisted')
     order by p.full_name;
end $$;

-- Digital student ID -----------------------------------------------------------
create table public.student_id_tokens (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(user_id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.student_id_tokens (student_id);

create or replace function public.issue_id_token() returns text
language plpgsql security definer set search_path = public as $$
declare v_token text;
begin
  if not exists (select 1 from students where user_id = auth.uid() and verification_status = 'verified') then
    raise exception 'not verified';
  end if;
  update student_id_tokens set revoked_at = now() where student_id = auth.uid() and revoked_at is null;
  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into student_id_tokens (student_id, token, expires_at)
  values (auth.uid(), v_token, now() + make_interval(mins => setting_int('id.token_minutes', 30)));
  return v_token;
end $$;

create or replace function public.verify_id_token(p_token text)
returns table (full_name text, matric_no text, level smallint, is_carryover boolean, verification_status public.verification_status)
language plpgsql security definer set search_path = public as $$
declare v_student uuid;
begin
  if not has_permission('ids.verify') then raise exception 'forbidden'; end if;
  select t.student_id into v_student from student_id_tokens t
   where t.token = p_token and t.revoked_at is null and t.expires_at > now();
  if v_student is null then return; end if;
  perform write_audit('id.verified', 'student', v_student::text, '{}'::jsonb);
  return query
    select p.full_name, st.matric_no, st.level, st.is_carryover, st.verification_status
      from students st join profiles p on p.id = st.user_id where st.user_id = v_student;
end $$;

create or replace function public.revoke_student_tokens(p_student uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('records.write') then raise exception 'forbidden'; end if;
  update student_id_tokens set revoked_at = now() where student_id = p_student and revoked_at is null;
  perform write_audit('id.revoked', 'student', p_student::text, '{}'::jsonb);
end $$;

-- Function grants ----------------------------------------------------------------
revoke execute on function
  public.make_tutor(text), public.remove_tutor(uuid),
  public.propose_session(uuid, text, timestamptz, timestamptz, public.session_mode, text, text, integer, boolean),
  public.decide_session(uuid, boolean, text, text, text),
  public.reschedule_session(uuid, timestamptz, timestamptz, text, text),
  public.cancel_session(uuid, text), public.book_session(uuid), public.cancel_booking(uuid),
  public.open_checkin(uuid), public.get_checkin_code(uuid), public.check_in(uuid, text),
  public.mark_attendance(uuid, uuid, public.attendance_status, text), public.session_roster(uuid),
  public.issue_id_token(), public.verify_id_token(text), public.revoke_student_tokens(uuid)
from public, anon;
grant execute on function
  public.make_tutor(text), public.remove_tutor(uuid),
  public.propose_session(uuid, text, timestamptz, timestamptz, public.session_mode, text, text, integer, boolean),
  public.decide_session(uuid, boolean, text, text, text),
  public.reschedule_session(uuid, timestamptz, timestamptz, text, text),
  public.cancel_session(uuid, text), public.book_session(uuid), public.cancel_booking(uuid),
  public.open_checkin(uuid), public.get_checkin_code(uuid), public.check_in(uuid, text),
  public.mark_attendance(uuid, uuid, public.attendance_status, text), public.session_roster(uuid),
  public.issue_id_token(), public.verify_id_token(text), public.revoke_student_tokens(uuid)
to authenticated;

-- RLS ----------------------------------------------------------------------------
alter table public.tutor_subjects         enable row level security;
alter table public.tutorial_sessions      enable row level security;
alter table public.session_bookings       enable row level security;
alter table public.attendance_records     enable row level security;
alter table public.attendance_corrections enable row level security;
alter table public.session_checkin_codes  enable row level security;
alter table public.checkin_attempts       enable row level security;
alter table public.student_id_tokens      enable row level security;

revoke all on public.tutor_subjects, public.tutorial_sessions, public.session_bookings,
  public.attendance_records, public.attendance_corrections, public.session_checkin_codes,
  public.checkin_attempts, public.student_id_tokens from anon;
-- Codes, attempts and ID tokens are reachable only through the functions above.
revoke all on public.session_checkin_codes, public.checkin_attempts, public.student_id_tokens from authenticated;
revoke insert, update, delete on public.tutorial_sessions, public.session_bookings,
  public.attendance_records, public.attendance_corrections from authenticated;

create policy tutor_subjects_select on public.tutor_subjects for select to authenticated
  using (tutor_id = auth.uid() or public.has_permission('tutors.manage'));
create policy tutor_subjects_manage on public.tutor_subjects for all to authenticated
  using (public.has_permission('tutors.manage')) with check (public.has_permission('tutors.manage'));

create policy sessions_select on public.tutorial_sessions for select to authenticated using (
  tutor_id = auth.uid()
  or public.has_permission('tutors.manage')
  or (status = 'approved' and exists (
        select 1 from public.subject_registrations r
         where r.student_id = auth.uid() and r.subject_id = tutorial_sessions.subject_id and r.status = 'approved'))
);

create policy bookings_select on public.session_bookings for select to authenticated
  using (student_id = auth.uid() or public.has_permission('tutors.manage') or public.is_session_tutor(session_id));

create policy attendance_select on public.attendance_records for select to authenticated
  using (student_id = auth.uid() or public.has_permission('tutors.manage') or public.is_session_tutor(session_id));

create policy corrections_select on public.attendance_corrections for select to authenticated
  using (public.has_permission('tutors.manage'));

-- Tutor list for staff who hold tutors.manage but not roles.manage ------------------
create or replace function public.list_tutors()
returns table (user_id uuid, full_name text, email text, subject_ids uuid[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  return query
    select p.id, p.full_name, p.email,
           coalesce((select array_agg(ts.subject_id) from tutor_subjects ts where ts.tutor_id = p.id), '{}')
      from profiles p
      join user_roles ur on ur.user_id = p.id
      join roles r on r.id = ur.role_id and r.key = 'tutor'
     order by p.full_name nulls last;
end $$;
revoke execute on function public.list_tutors() from public, anon;
grant execute on function public.list_tutors() to authenticated;
