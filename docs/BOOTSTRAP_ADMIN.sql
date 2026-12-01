-- Run once in the Supabase SQL editor after you have signed up and confirmed your email.
insert into public.user_roles (user_id, role_id)
select p.id, r.id
from public.profiles p, public.roles r
where p.email = 'melchitobi@gmail.com' and r.key = 'super_admin'
on conflict do nothing;
