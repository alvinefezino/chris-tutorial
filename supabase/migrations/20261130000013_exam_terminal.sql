create table if not exists public.exam_violations (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.exam_attempts(id) on delete cascade,
  student_id uuid not null references public.students(user_id) on delete cascade,
  violation_type text not null check (violation_type in (
    'copy', 'cut', 'paste', 'context_menu', 'tab_hidden', 'window_blur',
    'fullscreen_exit', 'page_exit'
  )),
  detected_at timestamptz not null default now()
);

alter table public.exam_violations enable row level security;
revoke all on public.exam_violations from anon, authenticated;
grant select on public.exam_violations to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'exam_violations'
      and policyname = 'exam_violations_staff_read'
  ) then
    execute $policy$
      create policy exam_violations_staff_read on public.exam_violations for select to authenticated
        using (public.has_permission('results.publish') or public.has_permission('exams.manage'))
    $policy$;
  end if;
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

drop function if exists public.list_exam_results(uuid);
create function public.list_exam_results(p_exam uuid)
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

revoke execute on function public.flag_exam_violation(uuid, text) from public, anon;
grant execute on function public.flag_exam_violation(uuid, text) to authenticated;
revoke execute on function public.list_exam_results(uuid) from public, anon;
grant execute on function public.list_exam_results(uuid) to authenticated;
