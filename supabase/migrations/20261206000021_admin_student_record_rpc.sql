create function public.get_admin_student_record(p_student uuid)
returns table (
  user_id uuid,
  matric_no text,
  level smallint,
  department text,
  programme text,
  is_carryover boolean,
  verification_status public.verification_status,
  verification_reason text,
  verified_at timestamptz,
  full_name text,
  email text,
  phone text,
  avatar_path text,
  is_active boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_permission('records.view') then
    raise exception 'forbidden';
  end if;
  if p_student is null then
    raise exception 'student id required';
  end if;

  return query
    select s.user_id,
           s.matric_no,
           s.level,
           s.department,
           s.programme,
           s.is_carryover,
           s.verification_status,
           s.verification_reason,
           s.verified_at,
           p.full_name,
           p.email,
           p.phone,
           p.avatar_path,
           p.is_active
      from public.students s
      join public.profiles p on p.id = s.user_id
     where s.user_id = p_student;
end $$;

revoke all on function public.get_admin_student_record(uuid) from public, anon;
grant execute on function public.get_admin_student_record(uuid) to authenticated;
