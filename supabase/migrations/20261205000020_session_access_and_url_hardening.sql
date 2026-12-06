create or replace function public.is_session_tutor(p_session uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role('tutor')
     and exists (
       select 1
         from public.tutorial_sessions s
         join public.profiles p on p.id = s.tutor_id and p.is_active
        where s.id = p_session
          and s.tutor_id = auth.uid()
     );
$$;

drop policy if exists tutor_subjects_select on public.tutor_subjects;
create policy tutor_subjects_select on public.tutor_subjects for select to authenticated
  using (
    (tutor_id = auth.uid() and public.has_role('tutor'))
    or public.has_permission('tutors.manage')
  );

drop policy if exists sessions_select on public.tutorial_sessions;
create policy sessions_select on public.tutorial_sessions for select to authenticated using (
  public.is_session_tutor(id)
  or public.has_permission('tutors.manage')
  or (
    status = 'approved'
    and public.has_role('student')
    and exists (
      select 1
        from public.subject_registrations r
       where r.student_id = auth.uid()
         and r.subject_id = tutorial_sessions.subject_id
         and r.status = 'approved'
    )
  )
);

create or replace function public.validate_tutorial_session_meeting_url()
returns trigger
language plpgsql set search_path = '' as $$
begin
  new.meeting_url := nullif(btrim(new.meeting_url), '');
  if new.meeting_url is not null and (
    lower(left(new.meeting_url, 8)) <> 'https://'
    or split_part(new.meeting_url, '/', 3) = ''
    or split_part(split_part(new.meeting_url, '/', 3), '@', 2) <> ''
    or new.meeting_url ~ '[[:space:]]'
  ) then
    raise exception 'meeting URL must use HTTPS';
  end if;
  return new;
end $$;

create trigger tutorial_sessions_validate_meeting_url
before insert or update of meeting_url on public.tutorial_sessions
for each row execute function public.validate_tutorial_session_meeting_url();
