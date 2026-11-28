-- Living Code — database schema (Supabase / Postgres)
-- Design source: prototype v7 + design notes in the Living Code goal files.
-- Hard rule carried from the Personal Insight design note (2026-11-27):
--   insight_entries are OWNER-ONLY. No assistant key, no guest share, no
--   service path ever reads them. The assistant door's queries are built
--   against folders/cabinets only, and RLS below gives insight rows to the
--   owner and no one else.

create table if not exists public.cabinets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'My Cabinet',
  appearance text not null default 'midnight',
  paid_at timestamptz,  -- the $1.99 one-time stamp; null = preview cabinet
  created_at timestamptz not null default now()
);

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  drawer text not null check (drawer in ('A', 'U', 'G', 'C')),
  callout text not null,               -- e.g. 'G, Guardian Help'
  title text not null default '',
  summary text not null default '',
  body text not null default '',       -- the file page: full text a folder can hold (2026-11-28)
  body_len integer generated always as (length(body)) stored, -- page length, so lists load lite and pages load on open
  filed_by text not null default 'owner' check (filed_by in ('owner', 'assistant', 'guest')),
  filed_by_label text not null default '',  -- key/guest name stamp, e.g. 'Bros tools'
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Assistant door: owner-minted named keys. The raw key is shown ONCE at
-- creation; only its SHA-256 hash is stored. Revoking cuts access on the
-- very next call because every door request checks revoked_at.
create table if not exists public.assistant_keys (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  name text not null,                  -- e.g. 'Bros tools'
  key_prefix text not null,            -- e.g. 'lc_ded9' (display only)
  key_hash text not null unique,
  level text not null default 'none' check (level in ('none', 'read', 'read_file')),
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- Sharing between people (design note 2026-11-27): owner-initiated only,
-- scoped, instantly revocable, guests can never re-share or touch keys.
create table if not exists public.shares (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  guest_label text not null,
  scope text not null default 'cabinet' check (scope in ('cabinet', 'drawer')),
  drawer text check (drawer in ('A', 'U', 'G', 'C')),
  level text not null default 'read' check (level in ('read', 'read_file')),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- Feature board: yearly rounds; a close freezes voting; the top idea is
-- marked Built or Passed, and a Pass REQUIRES a public note (enforced in
-- the API layer — no silent graveyard).
create table if not exists public.feature_rounds (
  id uuid primary key default gen_random_uuid(),
  year int not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.feature_suggestions (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.feature_rounds (id) on delete cascade,
  author_label text not null default '',
  title text not null,                 -- 'What's the feature?'
  benefit text not null default '',    -- 'What would it do for you?'
  outcome text check (outcome in ('built', 'passed')),
  pass_note text,                      -- required when outcome = 'passed'
  created_at timestamptz not null default now()
);

create table if not exists public.feature_votes (
  id uuid primary key default gen_random_uuid(),
  suggestion_id uuid not null references public.feature_suggestions (id) on delete cascade,
  voter_id uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (suggestion_id, voter_id)
);

-- THE LOCKED DRAWER. Owner-only, forever. Never selected by the assistant
-- door, never included in template exports, survives template wipes.
create table if not exists public.insight_entries (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  heading text not null default '',
  body text not null default '',
  written_on date not null default current_date,  -- the WRITTEN stamp; never updated
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cabinets enable row level security;
alter table public.folders enable row level security;
alter table public.assistant_keys enable row level security;
alter table public.shares enable row level security;
alter table public.feature_rounds enable row level security;
alter table public.feature_suggestions enable row level security;
alter table public.feature_votes enable row level security;
alter table public.insight_entries enable row level security;

-- Owner policies: a signed-in owner sees and manages only their own cabinet
-- and everything inside it.
drop policy if exists "owner cabinets" on public.cabinets;
create policy "owner cabinets" on public.cabinets
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "owner folders" on public.folders;
create policy "owner folders" on public.folders
  for all using (cabinet_id in (select id from public.cabinets where owner_id = auth.uid()))
  with check (cabinet_id in (select id from public.cabinets where owner_id = auth.uid()));

drop policy if exists "owner keys" on public.assistant_keys;
create policy "owner keys" on public.assistant_keys
  for all using (cabinet_id in (select id from public.cabinets where owner_id = auth.uid()))
  with check (cabinet_id in (select id from public.cabinets where owner_id = auth.uid()));

drop policy if exists "owner shares" on public.shares;
create policy "owner shares" on public.shares
  for all using (cabinet_id in (select id from public.cabinets where owner_id = auth.uid()))
  with check (cabinet_id in (select id from public.cabinets where owner_id = auth.uid()));

drop policy if exists "owner insight" on public.insight_entries;
create policy "owner insight" on public.insight_entries
  for all using (cabinet_id in (select id from public.cabinets where owner_id = auth.uid()))
  with check (cabinet_id in (select id from public.cabinets where owner_id = auth.uid()));

-- Feature board is the app's public square: anyone may read rounds and
-- suggestions; signed-in users may suggest and vote.
drop policy if exists "board read rounds" on public.feature_rounds;
create policy "board read rounds" on public.feature_rounds for select using (true);
drop policy if exists "board read suggestions" on public.feature_suggestions;
create policy "board read suggestions" on public.feature_suggestions for select using (true);
drop policy if exists "board suggest" on public.feature_suggestions;
create policy "board suggest" on public.feature_suggestions for insert with check (auth.uid() is not null);
drop policy if exists "board read votes" on public.feature_votes;
create policy "board read votes" on public.feature_votes for select using (true);
drop policy if exists "board vote" on public.feature_votes;
create policy "board vote" on public.feature_votes for insert with check (auth.uid() = voter_id);
