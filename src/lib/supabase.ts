import { createBrowserClient } from "@supabase/ssr";

// The app runs in two modes:
//  - Demo mode (no env vars): the founder template renders from local seed
//    data so the cabinet can be owner-tested anywhere.
//  - Live mode: NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY
//    point at the Living Code project and data comes from Postgres with
//    row-level security doing the guarding.
export const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  );
}
