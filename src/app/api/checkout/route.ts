// The money block — step 1: open a Stripe Checkout for the $1.99
// one-time unlock. The owner must be signed in; their cabinet id and
// user id ride in the session metadata so the verify step can stamp
// the right cabinet and no other. Nothing is marked paid here — a
// created session is not a payment. Payment is proven in the verify
// route, against Stripe's own record of the session.

import { userFromRequest } from "@/lib/api-auth";
import { createServiceClient } from "@/lib/supabase-server";
import {
  createStripe,
  isCheckoutConfigured,
  PRICE_CENTS,
  PRICE_CURRENCY,
  PRODUCT_DESCRIPTION,
  PRODUCT_NAME,
} from "@/lib/stripe-server";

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

  let sb;
  try {
    sb = createServiceClient();
  } catch {
    return json({ error: "The checkout is not configured." }, 500);
  }

  const { data: cabinet, error: cabErr } = await sb
    .from("cabinets")
    .select("id, paid_at")
    .eq("owner_id", user.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (cabErr) {
    return json({ error: "Could not find your cabinet." }, 500);
  }
  if (!cabinet) {
    return json({ error: "You don't have a cabinet yet." }, 404);
  }
  if (cabinet.paid_at) {
    return json({ alreadyPaid: true, paidAt: cabinet.paid_at });
  }

  const origin =
    process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;

  try {
    const stripe = createStripe();
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: PRICE_CURRENCY,
            unit_amount: PRICE_CENTS,
            product_data: {
              name: PRODUCT_NAME,
              description: PRODUCT_DESCRIPTION,
            },
          },
        },
      ],
      metadata: { user_id: user.id, cabinet_id: cabinet.id },
      customer_email: user.email ?? undefined,
      success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancelled`,
    });
    if (!session.url) {
      return json({ error: "Stripe didn't hand back a checkout page." }, 502);
    }
    return json({ url: session.url });
  } catch {
    return json({ error: "The checkout could not be opened." }, 502);
  }
}
