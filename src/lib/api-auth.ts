// Shared bearer-token check for the money routes.
// The cabinet UI sends the signed-in owner's Supabase access token;
// the auth server itself validates it — a forged or expired token
// gets no user back, and the route stops there.

import { createClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";

export async function userFromRequest(request: Request): Promise<User | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
  if (!token) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;

  const sb = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await sb.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}
