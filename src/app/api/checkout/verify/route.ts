// The money block — step 2: prove the payment, then stamp the cabinet.
// Stripe sends the owner back to /?checkout=success&session_id=... and
// the cabinet UI calls here with that session id. This route believes
// Stripe, not the browser: it retrieves the session from Stripe, checks
// payment_status is "paid", and checks the session's metadata names
// THIS signed-in user — so one person's receipt can never unlock
// another person's cabinet. Only then is cabinets.paid_at stamped
// (service role; the stamp is idempotent, re-verifying is harmless).

import { userFromRequest } from "@/lib/api-auth";
import { createServiceClient } from "@/lib/supabase-server";
import { createStripe, isCheckoutConfigured } from "@/lib/stripe-server";

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  if (!isCheckoutConfigured()) {
    return json({ error: "Checkout isn't open yet." }, 503);
  }

  const user = await userFromRequest(request);
  if (!user) {
    return json({ error: "Sign in first." }, 401);
  }

  let body: { session_id?: string };
  try {
    body = (await request.json()) as { session_id?: string };
  } catch {
    return json({ error: "Request body must be JSON." }, 400);
  }
  const sessionId = (body.session_id ?? "").trim();
  if (!sessionId) {
    return json({ error: "A checkout session id is required." }, 400);
  }

  let session;
  try {
    session = await createStripe().checkout.sessions.retrieve(sessionId);
  } catch {
    return json({ error: "Stripe has no such checkout session." }, 404);
  }

  if (session.payment_status !== "paid") {
    return json({ error: "That checkout has not been paid." }, 402);
  }
  if (session.metadata?.user_id !== user.id) {
    return json({ error: "That receipt belongs to a different account." }, 403);
  }
  const cabinetId = session.metadata?.cabinet_id;
  if (!cabinetId) {
    return json({ error: "That checkout names no cabinet." }, 400);
  }

  let sb;
  try {
    sb = createServiceClient();
  } catch {
    return json({ error: "The checkout is not configured." }, 500);
  }

  const paidAt = new Date().toISOString();
  const { error: stampErr } = await sb
    .from("cabinets")
    .update({ paid_at: paidAt })
    .eq("id", cabinetId)
    .eq("owner_id", user.id)
    .is("paid_at", null);
  if (stampErr) {
    return json({ error: "The payment is real but the stamp failed." }, 500);
  }

  return json({ paid: true, paidAt });
}
