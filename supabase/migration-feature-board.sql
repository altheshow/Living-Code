-- Feature board — founder wiring + first round (2026-11-28).
-- The board tables and public read/suggest/vote policies already live in
-- schema.sql. This migration adds what the live board still needs:
--   * a founders table (one row: the founder's user id, taken from the
--     founder's own cabinet) — founder powers check membership here;
--   * founder insert/update on rounds, founder update on suggestions
--     (the Built / Passed verdicts);
--   * unvote (delete your own vote);
--   * the first open round, if none exists yet.
-- Additive and re-run safe.

create table if not exists public.founders (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.founders enable row level security;

drop policy if exists "founders read" on public.founders;
create policy "founders read" on public.founders for select using (true);

insert into public.founders (user_id)
select owner_id from public.cabinets
where id = 'fbb13b6c-969d-4ff1-8b95-6da93ee323aa'
on conflict do nothing;

drop policy if exists "board founder rounds write" on public.feature_rounds;
create policy "board founder rounds write" on public.feature_rounds
  for insert with check (auth.uid() in (select user_id from public.founders));

drop policy if exists "board founder rounds update" on public.feature_rounds;
create policy "board founder rounds update" on public.feature_rounds
  for update using (auth.uid() in (select user_id from public.founders))
  with check (auth.uid() in (select user_id from public.founders));

drop policy if exists "board founder verdicts" on public.feature_suggestions;
create policy "board founder verdicts" on public.feature_suggestions
  for update using (auth.uid() in (select user_id from public.founders))
  with check (auth.uid() in (select user_id from public.founders));

drop policy if exists "board unvote" on public.feature_votes;
create policy "board unvote" on public.feature_votes
  for delete using (auth.uid() = voter_id);

insert into public.feature_rounds (year, status)
select 2026, 'open'
where not exists (select 1 from public.feature_rounds);
