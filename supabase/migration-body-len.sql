-- Living Code — load pages only on open (Al's call, 2026-11-28).
-- The cabinet list loads folder rows WITHOUT the body text, so a cabinet
-- full of books stays lite. The page line still needs to know how long
-- each page is, so the database keeps the length beside the body: a
-- generated column that is always length(body), maintained by Postgres
-- itself on every insert and update. The body is fetched one folder at a
-- time, only when the owner taps "Open the file".
-- Additive only: no existing column or row is changed.

alter table public.folders
  add column if not exists body_len integer
  generated always as (length(body)) stored;
