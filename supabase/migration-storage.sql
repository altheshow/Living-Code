-- Living Code: private storage for folder photos and videos.
-- One bucket, not public. Every object lives under a path that starts
-- with its owner's user id (<uid>/<folder-id>/<file>), and the policies
-- below let an owner read, add, and remove only their own files.
-- Re-run safe: bucket insert is on-conflict-do-nothing, policies are
-- dropped and recreated.

insert into storage.buckets (id, name, public)
values ('folder-files', 'folder-files', false)
on conflict (id) do nothing;

drop policy if exists "lc owner read own files" on storage.objects;
drop policy if exists "lc owner upload own files" on storage.objects;
drop policy if exists "lc owner delete own files" on storage.objects;

create policy "lc owner read own files" on storage.objects
for select to authenticated
using (
  bucket_id = 'folder-files'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "lc owner upload own files" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'folder-files'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "lc owner delete own files" on storage.objects
for delete to authenticated
using (
  bucket_id = 'folder-files'
  and (storage.foldername(name))[1] = auth.uid()::text
);
