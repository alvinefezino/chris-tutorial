-- Standalone public profiles for The Chris Tutorial Team.
-- Content is managed by staff with tutors.manage and is published explicitly.
create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  role_title text check (char_length(role_title) <= 120),
  bio text check (char_length(bio) <= 800),
  photo_url text check (char_length(photo_url) <= 500),
  sort_order integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger team_members_updated_at before update on public.team_members
for each row execute function public.set_updated_at();

alter table public.team_members enable row level security;
revoke all on public.team_members from anon, authenticated;

create policy team_members_staff_select on public.team_members for select to authenticated
  using (public.has_permission('tutors.manage'));

create or replace function public.public_team_members()
returns table (name text, role_title text, bio text, photo_url text)
language sql stable security definer set search_path = public as $$
  select tm.name, tm.role_title, tm.bio, tm.photo_url
  from public.team_members tm
  where tm.published
  order by tm.sort_order, tm.name;
$$;

create or replace function public.save_team_member(
  p_id uuid,
  p_name text,
  p_role_title text,
  p_bio text,
  p_photo_url text,
  p_sort_order integer,
  p_published boolean
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name required'; end if;

  if p_id is null then
    insert into public.team_members (name, role_title, bio, photo_url, sort_order, published)
    values (trim(p_name), nullif(trim(p_role_title), ''), nullif(trim(p_bio), ''),
            nullif(trim(p_photo_url), ''), greatest(p_sort_order, 0), p_published)
    returning id into v_id;
    perform write_audit('team_member.created', 'team_member', v_id::text, '{}'::jsonb);
  else
    if not exists (select 1 from public.team_members where id = p_id) then
      raise exception 'team member not found';
    end if;
    update public.team_members
      set name = trim(p_name), role_title = nullif(trim(p_role_title), ''),
          bio = nullif(trim(p_bio), ''), photo_url = nullif(trim(p_photo_url), ''),
          sort_order = greatest(p_sort_order, 0), published = p_published
      where id = p_id;
    v_id := p_id;
    perform write_audit('team_member.updated', 'team_member', v_id::text, '{}'::jsonb);
  end if;

  return v_id;
end $$;

create or replace function public.delete_team_member(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.team_members where id = p_id) then
    raise exception 'team member not found';
  end if;
  delete from public.team_members where id = p_id;
  perform write_audit('team_member.deleted', 'team_member', p_id::text, '{}'::jsonb);
end $$;

create or replace function public.save_tutor_profile_admin(
  p_user uuid,
  p_name text,
  p_headline text,
  p_bio text,
  p_published boolean
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  if not exists (
    select 1 from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = p_user and r.key = 'tutor'
  ) then raise exception 'not a tutor'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name required'; end if;
  if p_published and length(trim(coalesce(p_bio, ''))) < 10 then
    raise exception 'profile incomplete';
  end if;
  insert into public.tutor_profiles (user_id, display_name, headline, bio, published)
  values (p_user, trim(p_name), nullif(trim(p_headline), ''), nullif(trim(p_bio), ''), p_published)
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        headline = excluded.headline,
        bio = excluded.bio,
        published = excluded.published;
  perform write_audit(case when p_published then 'tutor.profile.published' else 'tutor.profile.updated' end,
                      'profile', p_user::text, '{}'::jsonb);
end $$;

revoke execute on function public.public_team_members() from public;
grant execute on function public.public_team_members() to anon, authenticated;
revoke execute on function public.save_team_member(uuid, text, text, text, text, integer, boolean),
  public.delete_team_member(uuid), public.save_tutor_profile_admin(uuid, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.save_team_member(uuid, text, text, text, text, integer, boolean),
  public.delete_team_member(uuid), public.save_tutor_profile_admin(uuid, text, text, text, boolean)
  to authenticated;
