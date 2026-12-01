alter table public.tutor_profiles
  add column photo_path text check (char_length(photo_path) <= 500);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tutor-photos',
  'tutor-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_read_tutor_photo(p_path text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tutor_profiles tp
    where tp.photo_path = p_path
      and (tp.published or public.has_permission('tutors.manage'))
  );
$$;
revoke execute on function public.can_read_tutor_photo(text) from public;
grant execute on function public.can_read_tutor_photo(text) to anon, authenticated;

create policy "Published tutors and staff can view profile photos"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'tutor-photos' and public.can_read_tutor_photo(name));

create policy "Tutor managers can upload profile photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'tutor-photos' and public.has_permission('tutors.manage'));

create policy "Tutor managers can update profile photos"
  on storage.objects for update to authenticated
  using (bucket_id = 'tutor-photos' and public.has_permission('tutors.manage'))
  with check (bucket_id = 'tutor-photos' and public.has_permission('tutors.manage'));

create policy "Tutor managers can delete profile photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'tutor-photos' and public.has_permission('tutors.manage'));

drop function public.public_tutors();
create function public.public_tutors()
returns table (display_name text, headline text, bio text, subjects text[], photo_path text)
language sql stable security definer set search_path = public as $$
  select tp.display_name, tp.headline, tp.bio,
         coalesce((select array_agg(s.name order by s.name)
                     from tutor_subjects ts join subjects s on s.id = ts.subject_id and s.is_available
                    where ts.tutor_id = tp.user_id), '{}'),
         tp.photo_path
    from tutor_profiles tp
    join profiles p on p.id = tp.user_id and p.is_active
   where tp.published
     and exists (select 1 from user_roles ur join roles r on r.id = ur.role_id
                  where ur.user_id = tp.user_id and r.key = 'tutor')
   order by tp.display_name;
$$;

drop function public.list_tutors();
create function public.list_tutors()
returns table (user_id uuid, full_name text, email text, subject_ids uuid[],
               display_name text, headline text, bio text, photo_path text, published boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_permission('tutors.manage') then raise exception 'forbidden'; end if;
  return query
    select p.id, p.full_name, p.email,
           coalesce((select array_agg(ts.subject_id) from tutor_subjects ts where ts.tutor_id = p.id), '{}'),
           tp.display_name, tp.headline, tp.bio, tp.photo_path, coalesce(tp.published, false)
      from profiles p
      join user_roles ur on ur.user_id = p.id
      join roles r on r.id = ur.role_id and r.key = 'tutor'
      left join tutor_profiles tp on tp.user_id = p.id
     order by p.full_name nulls last;
end $$;

drop function public.save_tutor_profile_admin(uuid, text, text, text, boolean);
create function public.save_tutor_profile_admin(
  p_user uuid,
  p_name text,
  p_headline text,
  p_bio text,
  p_photo_path text,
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
  insert into public.tutor_profiles (user_id, display_name, headline, bio, photo_path, published)
  values (p_user, trim(p_name), nullif(trim(p_headline), ''), nullif(trim(p_bio), ''),
          nullif(trim(p_photo_path), ''), p_published)
  on conflict (user_id) do update
    set display_name = excluded.display_name,
        headline = excluded.headline,
        bio = excluded.bio,
        photo_path = excluded.photo_path,
        published = excluded.published;
  perform write_audit(case when p_published then 'tutor.profile.published' else 'tutor.profile.updated' end,
                      'profile', p_user::text, '{}'::jsonb);
end $$;

revoke execute on function public.public_tutors() from public, anon, authenticated;
grant execute on function public.public_tutors() to anon, authenticated;
revoke execute on function public.list_tutors() from public, anon, authenticated;
grant execute on function public.list_tutors() to authenticated;
revoke execute on function public.save_tutor_profile_admin(uuid, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.save_tutor_profile_admin(uuid, text, text, text, text, boolean)
  to authenticated;
