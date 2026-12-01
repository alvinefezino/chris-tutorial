-- Editable public website content.
-- Portal-owned data remains in subjects/packages; these keys control the public homepage copy.
insert into public.settings (key, value, description) values
  ('public_site.hero_title', '"Tutorials for 100-level and carryover students at FUTES Iyin-Ekiti"', 'Main public homepage heading'),
  ('public_site.hero_description', '"Register for your subjects, see tutorial schedules, take practice tests and sit examinations in one place."', 'Main public homepage introduction'),
  ('public_site.about_title', '"About Chris Tutorial"', 'Public homepage about section heading'),
  ('public_site.about_text', '"Chris Tutorial provides organised academic support, subject registration, tutorial schedules, attendance and learning resources for 100-level and carryover students."', 'Public homepage about section text'),
  ('public_site.how_title', '"How to get started"', 'Public homepage setup heading'),
  ('public_site.how_steps', '["Register and confirm your email.","Submit your matriculation number for verification.","Register your subjects and pick a package."]', 'Public homepage setup steps'),
  ('public_site.support_email', '""', 'Public support email'),
  ('public_site.support_phone', '""', 'Public support phone'),
  ('public_site.support_text', '"Contact details are added by the administrators here."', 'Public support description')
on conflict (key) do nothing;

create or replace function public.public_site_content()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_result jsonb := '{}'::jsonb;
begin
  select jsonb_object_agg(s.key, s.value) into v_result
  from public.settings s
  where s.key like 'public_site.%';
  return coalesce(v_result, '{}'::jsonb);
end $$;

create or replace function public.save_site_content(
  p_hero_title text,
  p_hero_description text,
  p_about_title text,
  p_about_text text,
  p_how_title text,
  p_how_steps text[],
  p_support_email text,
  p_support_phone text,
  p_support_text text
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_permission('admin.actions') then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_hero_title, ''))) < 2 then raise exception 'hero title required'; end if;
  if length(trim(coalesce(p_about_text, ''))) < 10 then raise exception 'about text required'; end if;

  insert into public.settings (key, value)
  values
    ('public_site.hero_title', to_jsonb(trim(p_hero_title))),
    ('public_site.hero_description', to_jsonb(trim(p_hero_description))),
    ('public_site.about_title', to_jsonb(trim(p_about_title))),
    ('public_site.about_text', to_jsonb(trim(p_about_text))),
    ('public_site.how_title', to_jsonb(trim(p_how_title))),
    ('public_site.how_steps', to_jsonb(p_how_steps)),
    ('public_site.support_email', to_jsonb(trim(p_support_email))),
    ('public_site.support_phone', to_jsonb(trim(p_support_phone))),
    ('public_site.support_text', to_jsonb(trim(p_support_text)))
  on conflict (key) do update set value = excluded.value;

  perform write_audit('site_content.updated', 'settings', null, '{}'::jsonb);
end $$;

revoke execute on function public.public_site_content(), public.save_site_content(text, text, text, text, text, text[], text, text, text) from public, anon, authenticated;
grant execute on function public.public_site_content() to anon, authenticated;
grant execute on function public.save_site_content(text, text, text, text, text, text[], text, text, text) to authenticated;
