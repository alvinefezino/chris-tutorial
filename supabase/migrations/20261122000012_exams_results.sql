create table public.exams (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete restrict,
  title text not null check (char_length(title) between 2 and 120),
  description text check (char_length(description) <= 1000),
  duration_minutes smallint not null check (duration_minutes between 1 and 300),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  results_published_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (closes_at > opens_at)
);
create index exams_status_window on public.exams(status, opens_at, closes_at);
create trigger exams_updated_at before update on public.exams
for each row execute function public.set_updated_at();

create table public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 2 and 2000),
  options text[] not null check (cardinality(options) between 2 and 6),
  correct_option smallint not null,
  points smallint not null default 1 check (points between 1 and 100),
  created_at timestamptz not null default now(),
  check (correct_option between 1 and cardinality(options))
);
create index exam_questions_order on public.exam_questions(exam_id, created_at, id);

create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete restrict,
  student_id uuid not null references public.students(user_id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score_points integer,
  max_points integer,
  created_at timestamptz not null default now(),
  unique (exam_id, student_id),
  check (
    (submitted_at is null and score_points is null and max_points is null)
    or (submitted_at is not null and score_points is not null and max_points is not null)
  )
);
create index exam_attempts_student on public.exam_attempts(student_id, created_at desc);
create index exam_attempts_exam on public.exam_attempts(exam_id, submitted_at);

create table public.exam_answers (
  attempt_id uuid not null references public.exam_attempts(id) on delete cascade,
  question_id uuid not null references public.exam_questions(id) on delete cascade,
  selected_option smallint not null,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table public.exam_violations (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.exam_attempts(id) on delete cascade,
  student_id uuid not null references public.students(user_id) on delete cascade,
  violation_type text not null check (violation_type in (
    'copy', 'cut', 'paste', 'context_menu', 'tab_hidden', 'window_blur',
    'fullscreen_exit', 'page_exit'
  )),
  detected_at timestamptz not null default now()
);

alter table public.exams enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_answers enable row level security;
alter table public.exam_violations enable row level security;

revoke all on public.exams, public.exam_questions, public.exam_attempts, public.exam_answers, public.exam_violations from anon;
revoke insert, update, delete on public.exams, public.exam_questions, public.exam_attempts, public.exam_answers, public.exam_violations from authenticated;
grant select on public.exams, public.exam_questions, public.exam_attempts to authenticated;
grant insert, update, delete on public.exam_questions to authenticated;

create policy exams_read on public.exams for select to authenticated
  using (status = 'published' or public.has_permission('exams.manage') or public.has_permission('results.publish'));
create policy exam_questions_staff_read on public.exam_questions for select to authenticated
  using (public.has_permission('exams.manage') or public.has_permission('results.publish'));
create policy exam_questions_staff_insert on public.exam_questions for insert to authenticated
  with check (
    public.has_permission('exams.manage')
    and exists (select 1 from public.exams e where e.id = exam_id and e.status = 'draft')
  );
create policy exam_questions_staff_update on public.exam_questions for update to authenticated
  using (public.has_permission('exams.manage') and exists (
    select 1 from public.exams e where e.id = exam_id and e.status = 'draft'
  ))
  with check (public.has_permission('exams.manage') and exists (
    select 1 from public.exams e where e.id = exam_id and e.status = 'draft'
  ));
create policy exam_questions_staff_delete on public.exam_questions for delete to authenticated
  using (public.has_permission('exams.manage') and exists (
    select 1 from public.exams e where e.id = exam_id and e.status = 'draft'
  ));
create policy exam_attempts_read on public.exam_attempts for select to authenticated
  using (
    (student_id = auth.uid() and exists (
      select 1 from public.exams e where e.id = exam_id and e.results_published_at is not null
    ))
    or public.has_permission('results.publish')
  );
create policy exam_violations_staff_read on public.exam_violations for select to authenticated
  using (public.has_permission('results.publish') or public.has_permission('exams.manage'));

create or replace function public.create_exam(
  p_subject uuid,
  p_title text,
  p_description text,
  p_duration_minutes smallint,
  p_opens_at timestamptz,
  p_closes_at timestamptz
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_exam uuid;
begin
  if not public.has_permission('exams.manage') then raise exception 'forbidden'; end if;
  if p_title is null or char_length(trim(p_title)) not between 2 and 120 then raise exception 'invalid title'; end if;
  if p_duration_minutes not between 1 and 300 then raise exception 'invalid duration'; end if;
  if p_opens_at is null or p_closes_at is null or p_closes_at <= p_opens_at then raise exception 'invalid schedule'; end if;
  if not exists (select 1 from public.subjects where id = p_subject) then raise exception 'subject not found'; end if;

  insert into public.exams(subject_id, title, description, duration_minutes, opens_at, closes_at, created_by)
  values (p_subject, trim(p_title), nullif(trim(coalesce(p_description, '')), ''),
          p_duration_minutes, p_opens_at, p_closes_at, auth.uid())
  returning id into v_exam;
  perform public.write_audit('exam.created', 'exam', v_exam::text, jsonb_build_object('subject_id', p_subject));
  return v_exam;
end $$;

create or replace function public.publish_exam(p_exam uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e public.exams;
begin
  if not public.has_permission('exams.manage') then raise exception 'forbidden'; end if;
  select * into e from public.exams where id = p_exam for update;
  if not found or e.status <> 'draft' then raise exception 'draft exam not found'; end if;
  if not exists (select 1 from public.exam_questions where exam_id = p_exam) then raise exception 'questions required'; end if;
  update public.exams set status = 'published', published_at = now() where id = p_exam;
  perform public.write_audit('exam.published', 'exam', p_exam::text, '{}'::jsonb);
end $$;

create or replace function public.publish_exam_results(p_exam uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e public.exams;
  v_finalized integer;
begin
  if not public.has_permission('results.publish') then raise exception 'forbidden'; end if;
  select * into e from public.exams where id = p_exam for update;
  if not found or e.status <> 'published' then raise exception 'published exam not found'; end if;
  if e.closes_at > now() then raise exception 'exam still open'; end if;
  if e.results_published_at is not null then raise exception 'results already published'; end if;

  update public.exam_attempts a
     set submitted_at = least(now(), least(a.started_at + make_interval(mins => e.duration_minutes), e.closes_at)),
         score_points = coalesce((
           select sum(q.points) filter (where ans.selected_option = q.correct_option)
             from public.exam_questions q
             left join public.exam_answers ans on ans.question_id = q.id and ans.attempt_id = a.id
            where q.exam_id = p_exam
         ), 0),
         max_points = coalesce((
           select sum(q.points) from public.exam_questions q where q.exam_id = p_exam
         ), 0)
   where a.exam_id = p_exam and a.submitted_at is null;
  get diagnostics v_finalized = row_count;

  update public.exams set results_published_at = now() where id = p_exam;
  if v_finalized > 0 then
    perform public.write_audit(
      'exam.attempts.auto_submitted',
      'exam',
      p_exam::text,
      jsonb_build_object('count', v_finalized)
    );
  end if;
  perform public.write_audit('exam.results.published', 'exam', p_exam::text, '{}'::jsonb);
end $$;

create or replace function public.list_student_exams()
returns table (
  exam_id uuid, subject_id uuid, subject_name text, title text, description text,
  duration_minutes smallint, opens_at timestamptz, closes_at timestamptz,
  attempt_status text, results_published boolean, can_start boolean
)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.has_role('student') then raise exception 'student role required'; end if;
  return query
    select e.id, e.subject_id, s.name, e.title, e.description, e.duration_minutes,
           e.opens_at, e.closes_at,
           case when a.id is null then null
                when a.submitted_at is null then 'in_progress'
                else 'submitted' end,
           e.results_published_at is not null,
           coalesce((st.verification_status = 'verified'
             and sr.status = 'approved'
             and sub.student_id is not null
             and now() >= e.opens_at
             and now() < e.closes_at
             and a.id is null), false)
      from public.exams e
      join public.subjects s on s.id = e.subject_id
      join public.students st on st.user_id = auth.uid()
      left join public.exam_attempts a on a.exam_id = e.id and a.student_id = auth.uid()
      left join public.subject_registrations sr on sr.subject_id = e.subject_id
           and sr.student_id = auth.uid() and sr.status = 'approved'
      left join lateral (
        select su.student_id from public.subscriptions su
        where su.student_id = auth.uid() and su.subject_id = e.subject_id
          and su.starts_at <= now() and su.ends_at > now()
        limit 1
      ) sub on true
     where e.status = 'published'
       and (e.closes_at > now() or a.id is not null)
     order by e.opens_at desc;
end $$;

create or replace function public.finalize_exam_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.exam_attempts;
  e public.exams;
  v_score integer;
  v_max integer;
  v_deadline timestamptz;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into a from public.exam_attempts where id = p_attempt for update;
  if not found or a.student_id <> auth.uid() then raise exception 'attempt not found'; end if;
  if a.submitted_at is not null then return; end if;
  select * into e from public.exams where id = a.exam_id;
  v_deadline := least(a.started_at + make_interval(mins => e.duration_minutes), e.closes_at);

  select coalesce(sum(q.points) filter (where ans.selected_option = q.correct_option), 0),
         coalesce(sum(q.points), 0)
    into v_score, v_max
    from public.exam_questions q
    left join public.exam_answers ans on ans.question_id = q.id and ans.attempt_id = a.id
   where q.exam_id = e.id;

  update public.exam_attempts
     set submitted_at = least(now(), v_deadline), score_points = v_score, max_points = v_max
   where id = a.id;
  perform public.write_audit('exam.submitted', 'exam_attempt', a.id::text, '{}'::jsonb);
end $$;

create or replace function public.start_exam(p_exam uuid)
returns table (attempt_id uuid, started_at timestamptz, deadline_at timestamptz, submitted_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  e public.exams;
  a public.exam_attempts;
  st public.students;
  v_deadline timestamptz;
begin
  if auth.uid() is null or not public.has_role('student') then raise exception 'student role required'; end if;
  select * into e from public.exams where id = p_exam;
  if not found or e.status <> 'published' then raise exception 'exam unavailable'; end if;
  select * into a from public.exam_attempts where exam_id = p_exam and student_id = auth.uid() for update;
  if not found then
    select * into st from public.students where user_id = auth.uid();
    if not found or st.verification_status <> 'verified' then raise exception 'not verified'; end if;
    if not exists (select 1 from public.subject_registrations
                    where student_id = auth.uid() and subject_id = e.subject_id and status = 'approved') then
      raise exception 'not registered';
    end if;
    if not exists (select 1 from public.subscriptions
                    where student_id = auth.uid() and subject_id = e.subject_id
                      and starts_at <= now() and ends_at > now()) then
      raise exception 'subscription required';
    end if;
    if now() < e.opens_at or now() >= e.closes_at then raise exception 'outside exam window'; end if;
    insert into public.exam_attempts(exam_id, student_id) values (p_exam, auth.uid())
    on conflict (exam_id, student_id) do nothing
    returning * into a;
    if not found then
      select * into a from public.exam_attempts
       where exam_id = p_exam and student_id = auth.uid() for update;
    end if;
  else
    if a.submitted_at is null then
      v_deadline := least(a.started_at + make_interval(mins => e.duration_minutes), e.closes_at);
      if now() >= v_deadline then
        perform public.finalize_exam_attempt(a.id);
        select * into a from public.exam_attempts where id = a.id;
      end if;
    end if;
  end if;

  v_deadline := least(a.started_at + make_interval(mins => e.duration_minutes), e.closes_at);
  return query select a.id, a.started_at, v_deadline, a.submitted_at;
end $$;

create or replace function public.get_exam_questions(p_attempt uuid)
returns table (question_id uuid, prompt text, options text[], points smallint, selected_option smallint)
language plpgsql stable security definer set search_path = public as $$
declare a public.exam_attempts; e public.exams;
begin
  if auth.uid() is null or not public.has_role('student') then raise exception 'student role required'; end if;
  select * into a from public.exam_attempts where id = p_attempt;
  if not found or a.student_id <> auth.uid() then raise exception 'attempt not found'; end if;
  if a.submitted_at is not null then raise exception 'attempt submitted'; end if;
  select * into e from public.exams where id = a.exam_id;
  if now() >= least(a.started_at + make_interval(mins => e.duration_minutes), e.closes_at) then
    raise exception 'attempt expired';
  end if;
  return query
    select q.id, q.prompt, q.options, q.points, ans.selected_option
      from public.exam_questions q
      left join public.exam_answers ans on ans.question_id = q.id and ans.attempt_id = a.id
     where q.exam_id = a.exam_id
     order by q.created_at, q.id;
end $$;

create or replace function public.save_exam_answer(p_attempt uuid, p_question uuid, p_option smallint)
returns void
language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts; e public.exams; q public.exam_questions;
begin
  if auth.uid() is null or not public.has_role('student') then raise exception 'student role required'; end if;
  select * into a from public.exam_attempts where id = p_attempt for update;
  if not found or a.student_id <> auth.uid() then raise exception 'attempt not found'; end if;
  if a.submitted_at is not null then raise exception 'attempt submitted'; end if;
  select * into e from public.exams where id = a.exam_id;
  if now() >= least(a.started_at + make_interval(mins => e.duration_minutes), e.closes_at) then
    raise exception 'attempt expired';
  end if;
  select * into q from public.exam_questions where id = p_question and exam_id = a.exam_id;
  if not found or p_option < 1 or p_option > cardinality(q.options) then raise exception 'invalid answer'; end if;

  insert into public.exam_answers(attempt_id, question_id, selected_option)
  values (a.id, q.id, p_option)
  on conflict (attempt_id, question_id) do update
    set selected_option = excluded.selected_option, updated_at = now();
end $$;

create or replace function public.submit_exam(p_attempt uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.finalize_exam_attempt(p_attempt);
end $$;

create or replace function public.flag_exam_violation(p_attempt uuid, p_violation_type text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts;
begin
  if auth.uid() is null or not public.has_role('student') then raise exception 'student role required'; end if;
  if p_violation_type not in (
    'copy', 'cut', 'paste', 'context_menu', 'tab_hidden', 'window_blur',
    'fullscreen_exit', 'page_exit'
  ) then
    raise exception 'invalid violation type';
  end if;

  select * into a from public.exam_attempts where id = p_attempt for update;
  if not found or a.student_id <> auth.uid() then raise exception 'attempt not found'; end if;
  if a.submitted_at is not null then return; end if;

  insert into public.exam_violations(attempt_id, student_id, violation_type)
  values (a.id, a.student_id, p_violation_type)
  on conflict (attempt_id) do nothing;
  perform public.finalize_exam_attempt(a.id);
  perform public.write_audit(
    'exam.violation.detected',
    'exam_attempt',
    a.id::text,
    jsonb_build_object('violation_type', p_violation_type)
  );
end $$;

create or replace function public.my_published_results()
returns table (exam_id uuid, exam_title text, subject_name text, score_points integer,
               max_points integer, submitted_at timestamptz, published_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.has_role('student') then raise exception 'student role required'; end if;
  return query
    select e.id, e.title, s.name, a.score_points, a.max_points, a.submitted_at, e.results_published_at
      from public.exam_attempts a
      join public.exams e on e.id = a.exam_id
      join public.subjects s on s.id = e.subject_id
     where a.student_id = auth.uid()
       and a.submitted_at is not null
       and e.results_published_at is not null
     order by e.results_published_at desc;
end $$;

create or replace function public.list_exam_results(p_exam uuid)
returns table (attempt_id uuid, student_name text, student_email text,
               score_points integer, max_points integer, submitted_at timestamptz, violation_type text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission('results.publish') then raise exception 'forbidden'; end if;
  return query
    select a.id, p.full_name, p.email, a.score_points, a.max_points, a.submitted_at, v.violation_type
      from public.exam_attempts a
      join public.profiles p on p.id = a.student_id
      left join public.exam_violations v on v.attempt_id = a.id
     where a.exam_id = p_exam and a.submitted_at is not null
     order by p.full_name nulls last, p.email;
end $$;

revoke execute on function public.create_exam(uuid, text, text, smallint, timestamptz, timestamptz) from public, anon;
revoke execute on function public.publish_exam(uuid) from public, anon;
revoke execute on function public.publish_exam_results(uuid) from public, anon;
revoke execute on function public.list_student_exams() from public, anon;
revoke execute on function public.finalize_exam_attempt(uuid) from public, anon, authenticated;
revoke execute on function public.start_exam(uuid) from public, anon;
revoke execute on function public.get_exam_questions(uuid) from public, anon;
revoke execute on function public.save_exam_answer(uuid, uuid, smallint) from public, anon;
revoke execute on function public.submit_exam(uuid) from public, anon;
revoke execute on function public.flag_exam_violation(uuid, text) from public, anon;
revoke execute on function public.my_published_results() from public, anon;
revoke execute on function public.list_exam_results(uuid) from public, anon;
grant execute on function public.create_exam(uuid, text, text, smallint, timestamptz, timestamptz) to authenticated;
grant execute on function public.publish_exam(uuid) to authenticated;
grant execute on function public.publish_exam_results(uuid) to authenticated;
grant execute on function public.list_student_exams() to authenticated;
grant execute on function public.start_exam(uuid) to authenticated;
grant execute on function public.get_exam_questions(uuid) to authenticated;
grant execute on function public.save_exam_answer(uuid, uuid, smallint) to authenticated;
grant execute on function public.submit_exam(uuid) to authenticated;
grant execute on function public.flag_exam_violation(uuid, text) to authenticated;
grant execute on function public.my_published_results() to authenticated;
grant execute on function public.list_exam_results(uuid) to authenticated;
