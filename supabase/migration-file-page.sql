-- Living Code — file page migration (2026-11-28)
-- Folders gain a long-text body: the file page. A folder keeps its
-- one-line summary on the front of the drawer and can now hold a whole
-- document inside, opened with one tap. Additive only — existing rows
-- get an empty page, nothing is rewritten, and insight_entries (the
-- locked drawer) are not touched by this migration in any way.
--
-- Run in the Supabase SQL editor (owner's hands), then redeploy the app.

alter table public.folders
  add column if not exists body text not null default '';
