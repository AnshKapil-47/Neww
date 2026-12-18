import type Stripe from 'stripe';
import { BadRequestError, ResourceNotFoundError, SubscriptionStatus } from '@lovable/common';
import type { PlanRepository, UserRepository } from '../repositories/types.js';
import type { SubscriptionService } from './subscription-service.js';
import type { StripeGateway } from './stripe-gateway.js';

type Logger = { debug(o: unknown, m?: string): void; warn(o: unknown, m?: string): void; error(o: unknown, m?: string): void };

const toDate = (epochSeconds: number | null | undefined): Date | null =>
  epochSeconds == null ? null : new Date(epochSeconds * 1000);

const idOf = (v: string | { id: string } | null | undefined): string | null =>
  v == null ? null : typeof v === 'string' ? v : v.id;

export function mapStripeStatus(status: string): SubscriptionStatus | null {
  switch (status) {
    case 'active':
      return SubscriptionStatus.ACTIVE;
    case 'trialing':
      return SubscriptionStatus.TRIALING;
    case 'past_due':
    case 'unpaid':
    case 'paused':
    case 'incomplete_expired':
      return SubscriptionStatus.PAST_DUE;
    case 'canceled':
      return SubscriptionStatus.CANCELED;
    case 'incomplete':
      return SubscriptionStatus.INCOMPLETE;
    default:
      return null;
  }
}

export class PaymentService {
  constructor(
    private readonly stripe: StripeGateway,
    private readonly users: UserRepository,
    private readonly plans: PlanRepository,
    private readonly subscriptions: SubscriptionService,
    private readonly frontendUrl: string,
    private readonly log: Logger,
  ) {}

  async createCheckoutSessionUrl(userId: number, planId: number): Promise<{ checkoutUrl: string | null }> {
    const plan = await this.plans.findById(planId);
    if (!plan) throw new ResourceNotFoundError('Plan', planId);
    const user = await this.users.findById(userId);
    if (!user) throw new ResourceNotFoundError('User not found', userId);
    if (!plan.stripePriceId) throw new BadRequestError(`Plan ${planId} has no Stripe price configured`);

    const params: Stripe.Checkout.SessionCreateParams = {
      line_items: [{ price: plan.stripePriceId, quantity: 1 }],
      mode: 'subscription',
      subscription_data: { billing_mode: { type: 'flexible' } },
      success_url: `${this.frontendUrl}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${this.frontendUrl}/cancel.html`,
      metadata: { user_id: String(userId), plan_id: String(plan.id) },
    };
    if (user.stripeCustomerId) params.customer = user.stripeCustomerId;
    else if (user.username) params.customer_email = user.username;

    const session = await this.stripe.createCheckoutSession(params);
    return { checkoutUrl: session.url };
  }

  async openCustomerPortal(userId: number): Promise<{ portalUrl: string | null }> {
    const user = await this.users.findById(userId);
    if (!user) throw new ResourceNotFoundError('User not found', userId);
    if (!user.stripeCustomerId) {
      throw new BadRequestError(`User does not have a Stripe Customer Id, UserId:${userId}`);
    }
    const session = await this.stripe.createPortalSession({
      customer: user.stripeCustomerId,
      return_url: this.frontendUrl,
    });
    return { portalUrl: session.url };
  }

  /** Verifies the signature, then dispatches. Throws BadRequestError on a bad signature. */
  async handleWebhook(rawBody: Buffer, signature: string): Promise<void> {
    let event: Stripe.Event;
    try {
      event = this.stripe.constructEvent(rawBody, signature);
    } catch (err) {
      // Java rethrew SignatureVerificationException as RuntimeException (500).
      this.log.warn({ err }, 'stripe signature verification failed');
      throw new BadRequestError('Invalid Stripe signature');
    }
    await this.handleWebhookEvent(event);
  }

  async handleWebhookEvent(event: Stripe.Event): Promise<void> {
    this.log.debug({ type: event.type }, 'handle stripe event');
    switch (event.type) {
      case 'checkout.session.completed':
        return this.onCheckoutSessionCompleted(event.data.object);
      // Java listened for "customer.subscription.completed", which Stripe never emits; the real
      // event is customer.subscription.updated. Both are accepted.
      case 'customer.subscription.updated':
      case 'customer.subscription.completed' as Stripe.Event['type']:
        return this.onSubscriptionUpdated(event.data.object as Stripe.Subscription);
      case 'customer.subscription.deleted':
        return this.subscriptions.cancelSubscription(event.data.object.id);
      case 'invoice.paid':
        return this.onInvoicePaid(event.data.object);
      // Java used "invoice.payment.failed" (not a real event name); Stripe sends invoice.payment_failed.
      case 'invoice.payment_failed':
      case 'invoice.payment.failed' as Stripe.Event['type']:
        return this.onInvoicePaymentFailed(event.data.object as Stripe.Invoice);
      default:
        this.log.debug({ type: event.type }, 'ignoring stripe event');
    }
  }

  private async onCheckoutSessionCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const userId = Number(session.metadata?.['user_id']);
    const planId = Number(session.metadata?.['plan_id']);
    const subscriptionId = idOf(session.subscription);
    const customerId = idOf(session.customer);
    if (!Number.isInteger(userId) || !Number.isInteger(planId) || !subscriptionId) {
      this.log.error({ sessionId: session.id }, 'checkout session without user_id/plan_id/subscription metadata');
      return; // a retry cannot fix this; acknowledge so Stripe stops resending
    }
    const user = await this.users.findById(userId);
    if (!user) throw new ResourceNotFoundError('User not found', userId);
    if (!user.stripeCustomerId && customerId) await this.users.setStripeCustomerId(userId, customerId);
    await this.subscriptions.activateSubscription(userId, planId, subscriptionId);
  }

  private async onSubscriptionUpdated(subscription: Stripe.Subscription): Promise<void> {
    const status = mapStripeStatus(subscription.status);
    if (!status) {
      this.log.warn({ status: subscription.status, id: subscription.id }, 'unknown stripe subscription status');
      return;
    }
    const item = subscription.items.data[0];
    const priceId = item?.price?.id;
    const plan = priceId ? await this.plans.findByStripePriceId(priceId) : null;
    await this.subscriptions.updateSubscription(subscription.id, {
      status,
      periodStart: toDate(item?.current_period_start),
      periodEnd: toDate(item?.current_period_end),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      planId: plan?.id ?? null,
    });
  }

  private async onInvoicePaid(invoice: Stripe.Invoice): Promise<void> {
    const subId = this.subscriptionIdOf(invoice);
    if (!subId) return;
    const subscription = await this.stripe.retrieveSubscription(subId);
    const item = subscription.items.data[0];
    await this.subscriptions.renewSubscriptionPeriod(
      subId,
      toDate(item?.current_period_start),
      toDate(item?.current_period_end),
    );
  }

  private async onInvoicePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
    const subId = this.subscriptionIdOf(invoice);
    if (subId) await this.subscriptions.markSubscriptionPastDue(subId);
  }

  private subscriptionIdOf(invoice: Stripe.Invoice): string | null {
    return idOf(invoice.parent?.subscription_details?.subscription);
  }
}
