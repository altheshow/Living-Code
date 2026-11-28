// Server-only Stripe client for the $1.99 checkout.
// The secret key lives in the STRIPE_SECRET_KEY env var (Vercel) and
// must never reach the browser — this file is imported only by API
// routes. While the key is absent the money block is simply closed:
// the checkout route answers 503 and the cabinet shows a calm
// "checkout isn't open yet" note instead of an error.

import Stripe from "stripe";

export const PRICE_CENTS = 199; // $1.99, one-time, for good
export const PRICE_CURRENCY = "cad";
export const PRODUCT_NAME = "Living Code — your personal filing cabinet";
export const PRODUCT_DESCRIPTION =
  "One-time payment. Your cabinet, unlocked for good. No subscription.";

// The canonical name is STRIPE_SECRET_KEY. The fallback below is the
// name that actually landed in Vercel on 2026-11-28 (one extra letter,
// typed on a phone through several AutoFill fights). The canonical
// name wins when both exist; when the live key is wired before the
// first real sale, it goes in under the proper name and this fallback
// can be removed.
function stripeSecretKey(): string | undefined {
  return process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECCRET_KEY;
}

export function isCheckoutConfigured(): boolean {
  return Boolean(stripeSecretKey());
}

export function createStripe(): Stripe {
  const key = stripeSecretKey();
  if (!key) {
    throw new Error("Stripe is not configured.");
  }
  return new Stripe(key);
}
