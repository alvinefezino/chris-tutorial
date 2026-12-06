alter table public.tutor_profiles
  add column if not exists sort_order integer not null default 0;

with ranked as (
  select tp.user_id,
         (row_number() over (
           order by coalesce(tp.display_name, p.full_name) nulls last, tp.user_id
         ) - 1)::integer as position
    from public.tutor_profiles tp
    left join public.profiles p on p.id = tp.user_id
)
update public.tutor_profiles tp
   set sort_order = ranked.position
  from ranked
 where ranked.user_id = tp.user_id;

with missing_tutors as (
  select p.id,
         (row_number() over (order by p.full_name nulls last, p.id) - 1)::integer as position
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    join public.roles r on r.id = ur.role_id and r.key = 'tutor'
    left join public.tutor_profiles tp on tp.user_id = p.id
   where tp.user_id is null
),
next_position as (
  select coalesce(max(sort_order) + 1, 0) as position
    from public.tutor_profiles
)
insert into public.tutor_profiles (user_id, sort_order)
select missing_tutors.id, next_position.position + missing_tutors.position
  from missing_tutors
 cross join next_position;

with ranked as (
  select id,
         (row_number() over (order by sort_order, name, id) - 1)::integer as position
    from public.team_members
)
update public.team_members tm
   set sort_order = ranked.position
  from ranked
 where ranked.id = tm.id;

create or replace function public.make_tutor(p_email text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  tutor_user uuid;
begin
  if not public.has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  select id
    into tutor_user
    from public.profiles
   where lower(email) = lower(trim(p_email))
     and is_active;
  if tutor_user is null then raise exception 'no account'; end if;
  if exists (select 1 from public.subject_registrations where student_id = tutor_user)
     or exists (select 1 from public.session_bookings where student_id = tutor_user) then
    raise exception 'has student activity';
  end if;

  perform pg_advisory_xact_lock(42, 1);
  delete from public.user_roles
   where user_id = tutor_user
     and role_id = (select id from public.roles where key = 'student');
  delete from public.students where user_id = tutor_user;
  insert into public.user_roles (user_id, role_id, granted_by)
  select tutor_user, id, auth.uid()
    from public.roles
   where key = 'tutor'
  on conflict do nothing;
  insert into public.tutor_profiles (user_id, sort_order)
  select tutor_user, coalesce(max(sort_order) + 1, 0)
    from public.tutor_profiles
   where true
  on conflict (user_id) do nothing;

  perform public.write_audit('tutor.created', 'profile', tutor_user::text, '{}'::jsonb);
end $$;

create or replace function public.save_tutor_profile(
  p_name text,
  p_headline text,
  p_bio text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('tutor') then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name required'; end if;

  insert into public.tutor_profiles (user_id, display_name, headline, bio, sort_order)
  values (
    auth.uid(),
    trim(p_name),
    nullif(trim(p_headline), ''),
    nullif(trim(p_bio), ''),
    coalesce((select max(sort_order) + 1 from public.tutor_profiles), 0)
  )
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        headline = excluded.headline,
        bio = excluded.bio,
        published = false;
end $$;

create or replace function public.public_tutors()
returns table (
  display_name text,
  headline text,
  bio text,
  subjects text[],
  photo_path text
)
language sql stable security definer set search_path = '' as $$
  select tp.display_name,
         tp.headline,
         tp.bio,
         coalesce((
           select array_agg(s.name order by s.name)
             from public.tutor_subjects ts
             join public.subjects s on s.id = ts.subject_id and s.is_available
            where ts.tutor_id = tp.user_id
         ), '{}'),
         tp.photo_path
    from public.tutor_profiles tp
    join public.profiles p on p.id = tp.user_id and p.is_active
   where tp.published
     and exists (
       select 1
         from public.user_roles ur
         join public.roles r on r.id = ur.role_id and r.key = 'tutor'
        where ur.user_id = tp.user_id
     )
   order by tp.sort_order, tp.display_name, tp.user_id;
$$;

create or replace function public.list_tutors()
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
     order by coalesce(tp.sort_order, 2147483647), p.full_name nulls last, p.id;
end $$;

create or replace function public.save_tutor_profile_admin(
  p_user uuid,
  p_name text,
  p_headline text,
  p_bio text,
  p_photo_path text,
  p_published boolean
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  if not exists (
    select 1
      from public.user_roles ur
      join public.roles r on r.id = ur.role_id
     where ur.user_id = p_user and r.key = 'tutor'
  ) then raise exception 'not a tutor'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name required'; end if;
  if p_published and length(trim(coalesce(p_bio, ''))) < 10 then
    raise exception 'profile incomplete';
  end if;

  insert into public.tutor_profiles (
    user_id, display_name, headline, bio, photo_path, published, sort_order
  )
  values (
    p_user,
    trim(p_name),
    nullif(trim(p_headline), ''),
    nullif(trim(p_bio), ''),
    nullif(trim(p_photo_path), ''),
    p_published,
    coalesce((select max(sort_order) + 1 from public.tutor_profiles), 0)
  )
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        headline = excluded.headline,
        bio = excluded.bio,
        photo_path = excluded.photo_path,
        published = excluded.published;

  perform public.write_audit(
    case when p_published then 'tutor.profile.published' else 'tutor.profile.updated' end,
    'profile',
    p_user::text,
    '{}'::jsonb
  );
end $$;

create or replace function public.public_team_members()
returns table (name text, role_title text, bio text, photo_url text)
language sql stable security definer set search_path = '' as $$
  select tm.name, tm.role_title, tm.bio, tm.photo_url
    from public.team_members tm
   where tm.published
   order by tm.sort_order, tm.name, tm.id;
$$;

create function public.move_tutor_order(p_user uuid, p_direction text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  current_position integer;
  adjacent_user uuid;
  adjacent_position integer;
begin
  if not public.has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  if p_direction is null or p_direction not in ('up', 'down') then
    raise exception 'invalid direction';
  end if;

  perform pg_advisory_xact_lock(42, 1);
  perform tp.user_id from public.tutor_profiles tp for update;
  if not exists (
    select 1
      from public.user_roles ur
      join public.roles r on r.id = ur.role_id
     where ur.user_id = p_user and r.key = 'tutor'
  ) then raise exception 'not a tutor'; end if;
  insert into public.tutor_profiles (user_id, sort_order)
  select p_user, coalesce(max(sort_order) + 1, 0)
    from public.tutor_profiles
   where true
  on conflict (user_id) do nothing;
  perform tp.user_id from public.tutor_profiles tp for update;

  with ranked as (
    select user_id,
           (row_number() over (
             order by sort_order, display_name nulls last, user_id
           ) - 1)::integer as position
      from public.tutor_profiles
  )
  update public.tutor_profiles tp
     set sort_order = ranked.position
    from ranked
   where ranked.user_id = tp.user_id
     and tp.sort_order is distinct from ranked.position;

  select sort_order
    into current_position
    from public.tutor_profiles
   where user_id = p_user;

  if p_direction = 'up' then
    select user_id, sort_order
      into adjacent_user, adjacent_position
      from public.tutor_profiles
     where sort_order < current_position
     order by sort_order desc
     limit 1;
  else
    select user_id, sort_order
      into adjacent_user, adjacent_position
      from public.tutor_profiles
     where sort_order > current_position
     order by sort_order
     limit 1;
  end if;

  if adjacent_user is null then return; end if;

  update public.tutor_profiles
     set sort_order = case
       when user_id = p_user then adjacent_position
       else current_position
     end
   where user_id in (p_user, adjacent_user);
end $$;

create function public.move_team_member_order(p_id uuid, p_direction text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  current_position integer;
  adjacent_id uuid;
  adjacent_position integer;
begin
  if not public.has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  if p_direction is null or p_direction not in ('up', 'down') then
    raise exception 'invalid direction';
  end if;

  perform pg_advisory_xact_lock(42, 2);
  perform tm.id from public.team_members tm for update;
  if not exists (select 1 from public.team_members where id = p_id) then
    raise exception 'team member not found';
  end if;

  with ranked as (
    select id,
           (row_number() over (order by sort_order, name, id) - 1)::integer as position
      from public.team_members
  )
  update public.team_members tm
     set sort_order = ranked.position
    from ranked
   where ranked.id = tm.id
     and tm.sort_order is distinct from ranked.position;

  select sort_order
    into current_position
    from public.team_members
   where id = p_id;

  if p_direction = 'up' then
    select id, sort_order
      into adjacent_id, adjacent_position
      from public.team_members
     where sort_order < current_position
     order by sort_order desc
     limit 1;
  else
    select id, sort_order
      into adjacent_id, adjacent_position
      from public.team_members
     where sort_order > current_position
     order by sort_order
     limit 1;
  end if;

  if adjacent_id is null then return; end if;

  update public.team_members
     set sort_order = case
       when id = p_id then adjacent_position
       else current_position
     end
   where id in (p_id, adjacent_id);
end $$;

revoke execute on function public.move_tutor_order(uuid, text),
  public.move_team_member_order(uuid, text) from public, anon, authenticated;
grant execute on function public.move_tutor_order(uuid, text),
  public.move_team_member_order(uuid, text) to authenticated;
