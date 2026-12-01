insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'student-photos',
  'student-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Students and records staff can view student photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'student-photos'
    and exists (
      select 1 from public.profiles p
      where p.avatar_path = name
        and (
          (p.id = auth.uid() and public.has_role('student'))
          or public.has_permission('records.view')
        )
    )
  );

create policy "Students can upload their own profile photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'student-photos'
    and public.has_role('student')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Students can update their own profile photos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'student-photos'
    and public.has_role('student')
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'student-photos'
    and public.has_role('student')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Students can delete their own profile photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'student-photos'
    and public.has_role('student')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create or replace function public.save_student_profile(
  p_full_name text,
  p_phone text,
  p_level smallint,
  p_department text,
  p_programme text,
  p_is_carryover boolean,
  p_avatar_path text,
  p_clear_avatar boolean
) returns void
language plpgsql security definer set search_path = public as $$
declare
  s public.students;
  clean_name text;
  clean_department text;
  clean_programme text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.has_role('student') then raise exception 'student role required'; end if;

  select * into s from public.students where user_id = auth.uid() for update;
  if not found then raise exception 'no student record'; end if;

  clean_name := nullif(trim(coalesce(p_full_name, '')), '');
  clean_department := nullif(trim(coalesce(p_department, '')), '');
  clean_programme := nullif(trim(coalesce(p_programme, '')), '');

  if p_full_name is not null and (clean_name is null or length(clean_name) < 2 or length(clean_name) > 80) then
    raise exception 'invalid name';
  end if;
  if p_phone is not null and length(trim(p_phone)) > 30 then
    raise exception 'invalid phone';
  end if;
  if p_level is not null and p_level not in (100, 200, 300, 400, 500, 600) then
    raise exception 'invalid level';
  end if;
  if (clean_department is null) <> (clean_programme is null) then
    raise exception 'department and programme must both be provided';
  end if;
  if length(coalesce(clean_department, '')) > 80 or length(coalesce(clean_programme, '')) > 80 then
    raise exception 'academic details too long';
  end if;
  if p_is_carryover is null then raise exception 'student type required'; end if;
  if p_avatar_path is not null and (
    p_avatar_path is distinct from (auth.uid()::text || '/profile')
    or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'student-photos' and o.name = p_avatar_path
    )
  ) then
    raise exception 'invalid profile photo';
  end if;
  if p_avatar_path is not null and p_clear_avatar then
    raise exception 'choose either a photo or remove the current photo';
  end if;

  if s.verification_status not in ('registered', 'rejected') and (
    p_level is distinct from s.level
    or clean_department is distinct from s.department
    or clean_programme is distinct from s.programme
    or p_is_carryover is distinct from s.is_carryover
  ) then
    raise exception 'academic details locked';
  end if;
  if s.verification_status not in ('registered', 'rejected')
     and p_full_name is not null
     and clean_name is distinct from (select p.full_name from public.profiles p where p.id = auth.uid()) then
    raise exception 'name locked after verification submission';
  end if;

  update public.profiles
     set full_name = coalesce(clean_name, full_name),
         phone = case when p_phone is null then phone else nullif(trim(p_phone), '') end,
         avatar_path = case
           when p_clear_avatar then null
           when p_avatar_path is not null then p_avatar_path
           else avatar_path
         end
   where id = auth.uid();

  update public.students
     set level = p_level,
         department = clean_department,
         programme = clean_programme,
         is_carryover = p_is_carryover
   where user_id = auth.uid();

  perform public.write_audit(
    'student.profile.updated',
    'student',
    auth.uid()::text,
    jsonb_build_object(
      'academic_details_updated',
        p_level is distinct from s.level
        or clean_department is distinct from s.department
        or clean_programme is distinct from s.programme
        or p_is_carryover is distinct from s.is_carryover,
      'photo_updated', p_avatar_path is not null or p_clear_avatar
    )
  );
end $$;

revoke execute on function public.save_student_profile(text, text, smallint, text, text, boolean, text, boolean)
  from public, anon;
grant execute on function public.save_student_profile(text, text, smallint, text, text, boolean, text, boolean)
  to authenticated;

revoke update (full_name, phone, avatar_path) on public.profiles from authenticated;
revoke update (level, department, programme, is_carryover) on public.students from authenticated;
