create or replace function public.list_verification_queue()
returns table (
  user_id uuid,
  matric_no text,
  level smallint,
  department text,
  updated_at timestamptz,
  full_name text,
  email text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.has_permission('verification.review') then
    raise exception 'forbidden';
  end if;

  return query
    select s.user_id, s.matric_no, s.level, s.department, s.updated_at, p.full_name, p.email
      from public.students s
      join public.profiles p on p.id = s.user_id
     where s.verification_status = 'pending_verification'
     order by s.updated_at asc
     limit 100;
end $$;

revoke execute on function public.list_verification_queue() from public, anon;
grant execute on function public.list_verification_queue() to authenticated;
