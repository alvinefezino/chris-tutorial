create policy "Tutor managers can read photos for upserts"
  on storage.objects for select to authenticated
  using (bucket_id = 'tutor-photos' and public.has_permission('tutors.manage'));
