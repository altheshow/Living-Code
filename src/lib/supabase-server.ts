// Server-only Supabase client for the assistant door.
// Uses the service-role key, which bypasses row-level security — that is
// exactly why this file must never be imported by client code. The door
// does its own guarding: it authenticates the presented assistant key by
// hash before it touches anything, and it only ever queries cabinets and
// folders. insight_entries are never selected here — the locked drawer
// stays locked because the door's code has no path to it.

import { createClient } from "@supabase/supabase-js";

export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Supabase service client is not configured.");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
