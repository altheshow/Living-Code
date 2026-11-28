-- Living Code — money block migration (2026-11-27)
-- Adds the payment stamp to cabinets. A cabinet with paid_at set is
-- unlocked for good (the $1.99 one-time purchase). New cabinets start
-- unpaid: the owner can look through their seeded cabinet, and the
-- write surfaces (filing, keys, the locked drawer's editor) open when
-- the checkout completes and the verify route stamps paid_at.
--
-- Every cabinet that already exists when this runs is grandfathered
-- (paid_at = now()): they were created before the paywall existed —
-- the founder's cabinet first among them.
--
-- Run once in the Supabase SQL editor. The column add is guarded and
-- safe to repeat; the grandfather update is not — it stamps every
-- unstamped cabinet, so run the whole file exactly once, now, while
-- the only cabinets in existence are pre-paywall ones.

alter table public.cabinets
  add column if not exists paid_at timestamptz;

update public.cabinets
  set paid_at = now()
  where paid_at is null;
