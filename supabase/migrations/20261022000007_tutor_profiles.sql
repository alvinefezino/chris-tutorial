-- Public tutor profiles. Tutors write their own text, an administrator decides what is shown publicly.
create table public.tutor_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  headline text check (char_length(headline) <= 120),
  bio text check (char_length(bio) <= 800),
  published boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger tutor_profiles_updated_at before update on public.tutor_profiles
for each row execute function public.set_updated_at();

alter table public.tutor_profiles enable row level security;
revoke all on public.tutor_profiles from anon;
revoke insert, update, delete on public.tutor_profiles from authenticated;
create policy tutor_profiles_select on public.tutor_profiles for select to authenticated
  using (user_id = auth.uid() or public.has_permission('tutors.manage'));

-- A tutor saves their own text. Editing a published profile takes it down until an admin approves it again.
create or replace function public.save_tutor_profile(p_name text, p_headline text, p_bio text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_role('tutor') then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name required'; end if;
  insert into tutor_profiles (user_id, display_name, headline, bio)
  values (auth.uid(), trim(p_name), nullif(trim(p_headline), ''), nullif(trim(p_bio), ''))
  on conflict (user_id) do update
    set display_name = excluded.display_name, headline = excluded.headline, bio = excluded.bio,
        published = false;
end $$;

create or replace function public.set_tutor_published(p_user uuid, p_published boolean) returns void
language plpgsql security definer set search_path = public as $$
declare t tutor_profiles;
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  select * into t from tutor_profiles where user_id = p_user for update;
  if not found then raise exception 'no profile'; end if;
  if p_published and (length(trim(coalesce(t.display_name, ''))) < 2 or length(trim(coalesce(t.bio, ''))) < 10) then
    raise exception 'profile incomplete';
  end if;
  update tutor_profiles set published = p_published where user_id = p_user;
  perform write_audit(case when p_published then 'tutor.published' else 'tutor.unpublished' end,
                      'profile', p_user::text, '{}'::jsonb);
end $$;

-- The only thing the public can read: name, headline, bio and subjects. No ids, emails or phone numbers.
create or replace function public.public_tutors()
returns table (display_name text, headline text, bio text, subjects text[])
language sql stable security definer set search_path = public as $$
  select tp.display_name, tp.headline, tp.bio,
         coalesce((select array_agg(s.name order by s.name)
                     from tutor_subjects ts join subjects s on s.id = ts.subject_id and s.is_available
                    where ts.tutor_id = tp.user_id), '{}')
    from tutor_profiles tp
    join profiles p on p.id = tp.user_id and p.is_active
   where tp.published
     and exists (select 1 from user_roles ur join roles r on r.id = ur.role_id
                  where ur.user_id = tp.user_id and r.key = 'tutor')
   order by tp.display_name;
$$;

-- list_tutors now also reports profile state for the admin page.
drop function public.list_tutors();
create or replace function public.list_tutors()
returns table (user_id uuid, full_name text, email text, subject_ids uuid[],
               display_name text, headline text, bio text, published boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  return query
    select p.id, p.full_name, p.email,
           coalesce((select array_agg(ts.subject_id) from tutor_subjects ts where ts.tutor_id = p.id), '{}'),
           tp.display_name, tp.headline, tp.bio, coalesce(tp.published, false)
      from profiles p
      join user_roles ur on ur.user_id = p.id
      join roles r on r.id = ur.role_id and r.key = 'tutor'
      left join tutor_profiles tp on tp.user_id = p.id
     order by p.full_name nulls last;
end $$;

-- Removing the tutor role also removes the public profile.
create or replace function public.remove_tutor(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  if exists (select 1 from tutorial_sessions where tutor_id = p_user and status = 'approved' and ends_at > now()) then
    raise exception 'has upcoming sessions';
  end if;
  delete from user_roles where user_id = p_user and role_id = (select id from roles where key = 'tutor');
  delete from tutor_subjects where tutor_id = p_user;
  delete from tutor_profiles where user_id = p_user;
  perform write_audit('tutor.removed', 'profile', p_user::text, '{}'::jsonb);
end $$;

revoke execute on function public.save_tutor_profile(text, text, text), public.set_tutor_published(uuid, boolean),
  public.public_tutors(), public.list_tutors(), public.remove_tutor(uuid) from public, anon, authenticated;
grant execute on function public.save_tutor_profile(text, text, text), public.set_tutor_published(uuid, boolean),
  public.list_tutors(), public.remove_tutor(uuid) to authenticated;
grant execute on function public.public_tutors() to anon, authenticated;
