drop function public.list_admin_students(text, text, integer, integer);
create function public.list_admin_students(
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
  is_active boolean,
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
           p.is_active,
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

drop function public.list_tutors();
create function public.list_tutors()
returns table (
  user_id uuid,
  full_name text,
  email text,
  subject_ids uuid[],
  display_name text,
  headline text,
  bio text,
  photo_path text,
  published boolean,
  is_active boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_permission('tutors.manage') then
    raise exception 'forbidden';
  end if;

  return query
    select p.id,
           p.full_name,
           p.email,
           coalesce(
             (select array_agg(ts.subject_id)
                from public.tutor_subjects ts
               where ts.tutor_id = p.id),
             '{}'
           ),
           tp.display_name,
           tp.headline,
           tp.bio,
           tp.photo_path,
           coalesce(tp.published, false),
           p.is_active
      from public.profiles p
      join public.user_roles ur on ur.user_id = p.id
      join public.roles r on r.id = ur.role_id and r.key = 'tutor'
      left join public.tutor_profiles tp on tp.user_id = p.id
     order by p.full_name nulls last;
end $$;

revoke execute on function public.list_tutors() from public, anon, authenticated;
grant execute on function public.list_tutors() to authenticated;

create or replace function public.set_account_active(p_user uuid, p_active boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  target_roles text[];
begin
  if auth.uid() is null then
    raise exception 'forbidden';
  end if;
  if p_user is null or p_active is null then
    raise exception 'invalid request';
  end if;
  if p_user = auth.uid() then
    raise exception 'cannot manage own account';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user) then
    raise exception 'account not found';
  end if;

  select array_agg(r.key)
    into target_roles
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
   where ur.user_id = p_user;

  if target_roles is null
     or not (target_roles && array['student', 'tutor']::text[])
     or not (target_roles <@ array['student', 'tutor']::text[]) then
    raise exception 'unsupported account';
  end if;
  if 'student' = any(target_roles) and not public.has_permission('records.write') then
    raise exception 'forbidden';
  end if;
  if 'tutor' = any(target_roles) and not public.has_permission('tutors.manage') then
    raise exception 'forbidden';
  end if;

  update public.profiles
     set is_active = p_active
   where id = p_user
     and is_active is distinct from p_active;

  if found then
    perform public.write_audit(
      case when p_active then 'account.reactivated' else 'account.deactivated' end,
      'profile',
      p_user::text,
      jsonb_build_object('is_active', p_active)
    );
  end if;
end $$;

revoke execute on function public.set_account_active(uuid, boolean) from public, anon;
grant execute on function public.set_account_active(uuid, boolean) to authenticated;
