import { HttpError } from '@lovable/common';
import Stripe from 'stripe';

/** Thin seam over the Stripe SDK so the payment logic can be unit-tested without network access. */
export interface StripeGateway {
  createCheckoutSession(params: Stripe.Checkout.SessionCreateParams): Promise<{ url: string | null }>;
  createPortalSession(params: Stripe.BillingPortal.SessionCreateParams): Promise<{ url: string | null }>;
  retrieveSubscription(id: string): Promise<Stripe.Subscription>;
  /** Verifies the `Stripe-Signature` header against the RAW request body. Throws on mismatch. */
  constructEvent(rawBody: Buffer, signature: string): Stripe.Event;
}

export function createStripeGateway(apiKey: string, webhookSecret: string): StripeGateway {
  const stripe = new Stripe(apiKey);
  return {
    createCheckoutSession: (params) => stripe.checkout.sessions.create(params),
    createPortalSession: (params) => stripe.billingPortal.sessions.create(params),
    retrieveSubscription: (id) => stripe.subscriptions.retrieve(id),
    constructEvent: (rawBody, signature) => stripe.webhooks.constructEvent(rawBody, signature, webhookSecret),
  };
}

/** Used when STRIPE_DISABLED=true: the Stripe code stays in place, every call answers 503. */
export function createDisabledStripeGateway(): StripeGateway {
  const off = (): never => {
    throw new HttpError('SERVICE_UNAVAILABLE', 'Payments are disabled (STRIPE_DISABLED=true)');
  };
  return { createCheckoutSession: off, createPortalSession: off, retrieveSubscription: off, constructEvent: off };
}
