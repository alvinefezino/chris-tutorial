insert into public.settings (key, value, description)
values (
  'whatsapp.group_link',
  to_jsonb(''::text),
  'WhatsApp group invite shown to students after submitting a fee receipt'
)
on conflict (key) do nothing;

drop policy if exists settings_select on public.settings;
create policy settings_select on public.settings for select to authenticated
  using (
    key <> 'whatsapp.group_link'
    or public.has_permission('admin.actions')
  );

create or replace function public.student_whatsapp_group_link()
returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  group_link text;
begin
  if auth.uid() is null or not public.has_role('student') then
    return null;
  end if;
  if not exists (
    select 1
      from public.manual_payment_submissions s
     where s.student_id = auth.uid()
       and s.status in ('submitted', 'confirmed')
  ) then
    return null;
  end if;

  select nullif(s.value #>> '{}', '')
    into group_link
    from public.settings s
   where s.key = 'whatsapp.group_link';
  return group_link;
end $$;

revoke execute on function public.student_whatsapp_group_link() from public, anon;
grant execute on function public.student_whatsapp_group_link() to authenticated;

update public.settings s
   set value = (
     select jsonb_agg(
       case
         when step.value = to_jsonb('Register and confirm your email.'::text)
           then to_jsonb('Create an account and sign in.'::text)
         else step.value
       end
       order by step.ordinality
     )
       from jsonb_array_elements(s.value) with ordinality as step(value, ordinality)
   )
 where s.key = 'public_site.how_steps'
   and jsonb_typeof(s.value) = 'array'
   and s.value @> jsonb_build_array('Register and confirm your email.');
