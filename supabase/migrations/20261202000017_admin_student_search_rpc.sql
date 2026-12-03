create or replace function public.list_admin_students(
  p_query text default null,
  p_status text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  matric_no text,
  level smallint,
  is_carryover boolean,
  verification_status public.verification_status,
  full_name text,
  email text,
  total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  search_term text := nullif(btrim(p_query), '');
begin
  if auth.uid() is null or not public.has_permission('records.view') then
    raise exception 'forbidden';
  end if;
  if p_status is not null and p_status not in ('registered', 'pending_verification', 'verified', 'rejected') then
    raise exception 'invalid status';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 then
    raise exception 'invalid pagination';
  end if;

  return query
    select s.user_id,
           s.matric_no,
           s.level,
           s.is_carryover,
           s.verification_status,
           p.full_name,
           p.email,
           count(*) over ()
      from public.students s
      join public.profiles p on p.id = s.user_id
     where (p_status is null or s.verification_status = p_status::public.verification_status)
       and (
         search_term is null
         or position(lower(search_term) in lower(
           coalesce(s.matric_no, '') || ' ' || coalesce(p.full_name, '') || ' ' || p.email
         )) > 0
       )
     order by s.created_at desc, s.user_id
     limit p_limit
    offset p_offset;
end $$;

revoke execute on function public.list_admin_students(text, text, integer, integer) from public, anon;
grant execute on function public.list_admin_students(text, text, integer, integer) to authenticated;
