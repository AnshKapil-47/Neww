import Stripe from 'stripe';
import { buildApp, signAccessToken, type SubscriptionStatus } from '@lovable/common';
import { accountRoutes } from '../src/routes/index.js';
import { AuthService } from '../src/services/auth-service.js';
import { PaymentService } from '../src/services/payment-service.js';
import { SubscriptionService } from '../src/services/subscription-service.js';
import type { StripeGateway } from '../src/services/stripe-gateway.js';
import type {
  PlanRecord,
  PlanRepository,
  SubscriptionPatch,
  SubscriptionRecord,
  SubscriptionRepository,
  UserRecord,
  UserRepository,
} from '../src/repositories/types.js';

export const JWT_SECRET = 's'.repeat(40);
export const WEBHOOK_SECRET = 'whsec_test_secret';

export class FakeUsers implements UserRepository {
  rows: UserRecord[] = [];
  private seq = 0;
  async findById(id: number) {
    return this.rows.find((u) => u.id === id) ?? null;
  }
  async findByUsername(username: string) {
    return this.rows.find((u) => u.username === username) ?? null;
  }
  async findByUsernameIgnoreCase(username: string) {
    return this.rows.find((u) => u.username?.toLowerCase() === username.toLowerCase()) ?? null;
  }
  async create(i: { username: string; name: string; passwordHash: string }) {
    const u: UserRecord = {
      id: ++this.seq, username: i.username, name: i.name, password: i.passwordHash, stripeCustomerId: null, deletedAt: null,
    };
    this.rows.push(u);
    return u;
  }
  async setStripeCustomerId(id: number, c: string) {
    const u = this.rows.find((r) => r.id === id);
    if (u) u.stripeCustomerId = c;
  }
}

export class FakePlans implements PlanRepository {
  rows: PlanRecord[] = [
    { id: 1, name: 'PRO', stripePriceId: 'price_pro', maxProjects: 10, maxTokensPerDay: 5000, unlimitedAi: false },
    { id: 2, name: 'MAX', stripePriceId: 'price_max', maxProjects: 50, maxTokensPerDay: null, unlimitedAi: true },
  ];
  async findById(id: number) {
    return this.rows.find((p) => p.id === id) ?? null;
  }
  async findByStripePriceId(price: string) {
    return this.rows.find((p) => p.stripePriceId === price) ?? null;
  }
}

export class FakeSubs implements SubscriptionRepository {
  rows: SubscriptionRecord[] = [];
  private seq = 0;
  constructor(private readonly plans: FakePlans) {}
  async findByUserIdAndStatusIn(userId: number, statuses: readonly SubscriptionStatus[]) {
    return this.rows.find((s) => s.userId === userId && s.status && statuses.includes(s.status)) ?? null;
  }
  async existsByStripeSubscriptionId(id: string) {
    return this.rows.some((s) => s.stripeSubscriptionId === id);
  }
  async findByStripeSubscriptionId(id: string) {
    return this.rows.find((s) => s.stripeSubscriptionId === id) ?? null;
  }
  async create(i: { userId: number; planId: number; stripeSubscriptionId: string; status: SubscriptionStatus }) {
    const plan = (await this.plans.findById(i.planId))!;
    this.rows.push({
      id: ++this.seq, userId: i.userId, plan, status: i.status, stripeSubscriptionId: i.stripeSubscriptionId,
      currentPeriodStart: null, currentPeriodEnd: null, cancelAtPeriodEnd: false,
    });
  }
  async update(id: number, patch: SubscriptionPatch) {
    const s = this.rows.find((r) => r.id === id)!;
    const { planId, ...rest } = patch;
    Object.assign(s, rest);
    if (planId !== undefined) s.plan = (await this.plans.findById(planId))!;
  }
}

export interface Harness {
  app: Awaited<ReturnType<typeof buildApp>>;
  users: FakeUsers;
  plans: FakePlans;
  subs: FakeSubs;
  checkoutCalls: Stripe.Checkout.SessionCreateParams[];
  portalCalls: Stripe.BillingPortal.SessionCreateParams[];
  retrievable: Record<string, Stripe.Subscription>;
}

export async function makeHarness(): Promise<Harness> {
  const users = new FakeUsers();
  const plans = new FakePlans();
  const subs = new FakeSubs(plans);
  const checkoutCalls: Stripe.Checkout.SessionCreateParams[] = [];
  const portalCalls: Stripe.BillingPortal.SessionCreateParams[] = [];
  const retrievable: Record<string, Stripe.Subscription> = {};
  const real = new Stripe('sk_test_unused');
  const gateway: StripeGateway = {
    createCheckoutSession: async (p) => (checkoutCalls.push(p), { url: 'https://stripe.test/checkout' }),
    createPortalSession: async (p) => (portalCalls.push(p), { url: 'https://stripe.test/portal' }),
    retrieveSubscription: async (id) => retrievable[id]!,
    constructEvent: (raw, sig) => real.webhooks.constructEvent(raw, sig, WEBHOOK_SECRET),
  };
  const subscriptions = new SubscriptionService(subs, users, plans, { name: 'FREE', maxProjects: 100, maxTokensPerDay: 100000 });
  const app = await buildApp({
    serviceName: 'account-service',
    contextPath: '/account',
    jwtSecret: JWT_SECRET,
    logLevel: 'silent',
    routes: async (instance) => {
      const payments = new PaymentService(gateway, users, plans, subscriptions, 'http://front.test', instance.log);
      await instance.register(accountRoutes({ auth: new AuthService(users, JWT_SECRET), subscriptions, payments, users }));
    },
  });
  return { app, users, plans, subs, checkoutCalls, portalCalls, retrievable };
}

export const bearer = async (userId: number, username = 'u@x.io') => ({
  authorization: `Bearer ${await signAccessToken({ userId, username, name: 'U' }, JWT_SECRET)}`,
});

/** Signs a Stripe webhook payload exactly like Stripe does. */
export function signedWebhook(event: unknown) {
  const payload = JSON.stringify(event);
  const header = new Stripe('sk_test_unused').webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  return { payload, headers: { 'content-type': 'application/json', 'stripe-signature': header } };
}
