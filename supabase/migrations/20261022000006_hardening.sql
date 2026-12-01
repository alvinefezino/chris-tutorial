-- Pin search_path on trigger helpers.
alter function public.set_updated_at() set search_path = '';
alter function public.audit_logs_immutable() set search_path = '';

-- Trigger functions and internal helpers do not need to be callable through the API.
revoke execute on function public.audit_row_change() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.has_role(text) from public, anon, authenticated;
revoke execute on function public.setting_int(text, integer) from public, anon, authenticated;

-- Row-level security policies for signed-in users still call this one.
revoke execute on function public.is_session_tutor(uuid) from public, anon;
grant execute on function public.is_session_tutor(uuid) to authenticated;
