drop policy if exists "Students can view their own profile photos" on storage.objects;
create policy "Students can view their own profile photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'student-photos'
    and public.has_role('student')
    and (storage.foldername(name))[1] = auth.uid()::text
  );
