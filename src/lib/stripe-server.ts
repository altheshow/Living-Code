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

export function isCheckoutConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function createStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("Stripe is not configured.");
  }
  return new Stripe(key);
}
