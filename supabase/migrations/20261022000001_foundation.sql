create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  is_system boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.permissions (
  key text primary key,
  description text not null
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role_id, permission_key)
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  avatar_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete restrict,
  granted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (user_id, role_id)
);
create index on public.user_roles (user_id);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (actor_id, created_at desc);
create index on public.audit_logs (entity_type, entity_id);

-- Helpers ---------------------------------------------------------------

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

create or replace function public.audit_logs_immutable() returns trigger
language plpgsql as $$
begin raise exception 'audit_logs is append-only'; end $$;

create trigger audit_logs_no_update before update or delete on public.audit_logs
for each row execute function public.audit_logs_immutable();

create or replace function public.has_permission(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from user_roles ur
    join roles r on r.id = ur.role_id
    join profiles pr on pr.id = ur.user_id and pr.is_active
    where ur.user_id = auth.uid()
      and (r.key = 'super_admin'
           or exists (select 1 from role_permissions rp
                      where rp.role_id = r.id and rp.permission_key = p))
  );
$$;

create or replace function public.has_role(k text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from user_roles ur
    join roles r on r.id = ur.role_id
    join profiles pr on pr.id = ur.user_id and pr.is_active
    where ur.user_id = auth.uid() and r.key = k
  );
$$;

create or replace function public.write_audit(
  p_action text, p_entity_type text, p_entity_id text, p_metadata jsonb default '{}'::jsonb
) returns void
language sql security definer set search_path = public as $$
  insert into audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, p_metadata);
$$;
revoke execute on function public.write_audit(text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name');
  insert into user_roles (user_id, role_id)
  select new.id, id from roles where key = 'student';
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- RLS -------------------------------------------------------------------

alter table public.roles            enable row level security;
alter table public.permissions      enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles         enable row level security;
alter table public.user_roles       enable row level security;
alter table public.audit_logs       enable row level security;

revoke all on public.roles, public.permissions, public.role_permissions,
              public.profiles, public.user_roles, public.audit_logs from anon;

-- Users can never edit email, is_active or roles through the API
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone, avatar_path) on public.profiles to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_permission('records.view'));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy roles_select on public.roles for select to authenticated using (true);
create policy roles_manage on public.roles for all to authenticated
  using (public.has_permission('roles.manage')) with check (public.has_permission('roles.manage'));

create policy permissions_select on public.permissions for select to authenticated using (true);

create policy role_permissions_select on public.role_permissions for select to authenticated using (true);
create policy role_permissions_manage on public.role_permissions for all to authenticated
  using (public.has_permission('roles.manage')) with check (public.has_permission('roles.manage'));

create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_permission('roles.manage'));
create policy user_roles_manage on public.user_roles for all to authenticated
  using (public.has_permission('roles.manage')) with check (public.has_permission('roles.manage'));

create policy audit_select on public.audit_logs for select to authenticated
  using (public.has_permission('audit.view'));

-- Default roles and permissions. Admins can edit the non-system roles. ----

insert into public.permissions (key, description) values
  ('records.view', 'View student and profile records'),
  ('records.write', 'Create and edit records'),
  ('verification.review', 'Approve or reject student verification'),
  ('registrations.approve', 'Approve subject registrations'),
  ('subjects.manage', 'Manage subjects and registration windows'),
  ('billing.manage', 'Manage packages, subscriptions and payments'),
  ('refunds.process', 'Approve and process refunds'),
  ('exams.manage', 'Manage questions, exams and schedules'),
  ('results.publish', 'Publish and correct results'),
  ('announcements.send', 'Create and send announcements'),
  ('tutors.manage', 'Manage tutors and sessions'),
  ('reports.access', 'Access reports and exports'),
  ('tickets.manage', 'Handle support tickets'),
  ('ai_kb.edit', 'Edit AI knowledge base'),
  ('roles.manage', 'Manage roles and permissions'),
  ('audit.view', 'View audit logs'),
  ('admin.actions', 'Perform privileged administrative actions');

insert into public.roles (key, name, is_system) values
  ('student', 'Student', true),
  ('tutor', 'Tutor', true),
  ('super_admin', 'Super Admin', true),
  ('finance_officer', 'Finance Officer', false),
  ('exam_manager', 'Exam Manager', false),
  ('academic_coordinator', 'Academic Coordinator', false),
  ('records_officer', 'Student Records Officer', false),
  ('support_agent', 'Support Agent', false),
  ('comms_manager', 'Communications Manager', false);

insert into public.role_permissions (role_id, permission_key)
select r.id, v.perm from (values
  ('finance_officer','records.view'), ('finance_officer','billing.manage'),
  ('finance_officer','refunds.process'), ('finance_officer','reports.access'),
  ('exam_manager','records.view'), ('exam_manager','exams.manage'),
  ('exam_manager','results.publish'), ('exam_manager','reports.access'),
  ('academic_coordinator','records.view'), ('academic_coordinator','records.write'),
  ('academic_coordinator','registrations.approve'), ('academic_coordinator','subjects.manage'),
  ('academic_coordinator','tutors.manage'), ('academic_coordinator','reports.access'),
  ('records_officer','records.view'), ('records_officer','records.write'),
  ('records_officer','verification.review'), ('records_officer','registrations.approve'),
  ('support_agent','records.view'), ('support_agent','tickets.manage'),
  ('comms_manager','announcements.send')
) as v(role_key, perm)
join public.roles r on r.key = v.role_key;
