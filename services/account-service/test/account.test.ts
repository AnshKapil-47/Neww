import bcrypt from 'bcryptjs';
import type Stripe from 'stripe';
import { beforeEach, describe, expect, it } from 'vitest';
import { verifyAccessToken } from '@lovable/common';
import { JWT_SECRET, bearer, makeHarness, signedWebhook, type Harness } from './helpers.js';

let h: Harness;
beforeEach(async () => {
  h = await makeHarness();
});

const signup = (body: object) => h.app.inject({ method: 'POST', url: '/account/auth/signup', payload: body });
const login = (body: object) => h.app.inject({ method: 'POST', url: '/account/auth/login', payload: body });

describe('auth', () => {
  it('signup returns AuthResponse with a Java-compatible token and a BCrypt hash', async () => {
    const res = await signup({ username: 'ada@x.io', name: 'Ada', password: 'secret1' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.user).toEqual({ id: 1, username: 'ada@x.io', name: 'Ada' });
    expect(await verifyAccessToken(body.token, JWT_SECRET)).toEqual({ userId: 1, username: 'ada@x.io', name: 'Ada' });
    expect(h.users.rows[0]!.password).toMatch(/^\$2[aby]\$10\$/);
  });

  it('duplicate username -> 400 with the Java message', async () => {
    await signup({ username: 'ada@x.io', name: 'Ada', password: 'secret1' });
    const res = await signup({ username: 'ada@x.io', name: 'Ada', password: 'secret1' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ status: 'BAD_REQUEST', message: 'User already exists with username: ada@x.io' });
  });

  it('validates signup input', async () => {
    const res = await signup({ username: 'nope', name: '', password: 'x' });
    expect(res.statusCode).toBe(400);
    expect(res.json().errors.map((e: { field: string }) => e.field).sort()).toEqual(['name', 'password', 'username']);
  });

  it('login works, including with a Spring-generated $2a$ hash', async () => {
    const springHash = (await bcrypt.hash('secret1', 10)).replace(/^\$2b\$/, '$2a$');
    h.users.rows.push({ id: 9, username: 'old@x.io', name: 'Old', password: springHash, stripeCustomerId: null, deletedAt: null });
    const res = await login({ username: 'old@x.io', password: 'secret1' });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.id).toBe(9);
  });

  it('bad password and unknown user both -> 401 "Bad credentials"', async () => {
    await signup({ username: 'ada@x.io', name: 'Ada', password: 'secret1' });
    for (const body of [
      { username: 'ada@x.io', password: 'wrong' },
      { username: 'ghost@x.io', password: 'secret1' },
    ]) {
      const res = await login(body);
      expect(res.statusCode).toBe(401);
      expect(res.json()).toMatchObject({ status: 'UNAUTHORIZED', message: 'Authentication failed: Bad credentials' });
    }
  });
});

describe('internal endpoints', () => {
  beforeEach(async () => {
    await signup({ username: 'Ada@X.io', name: 'Ada', password: 'secret1' });
  });

  it('GET users/{id}', async () => {
    expect((await h.app.inject('/account/internal/v1/users/1')).json()).toEqual({ id: 1, username: 'Ada@X.io', name: 'Ada' });
    const missing = await h.app.inject('/account/internal/v1/users/99');
    expect(missing.statusCode).toBe(404);
    expect(missing.json().message).toBe('User with id 99');
  });

  it('GET users/by-email is case-insensitive and returns an empty 200 body when absent', async () => {
    const hit = await h.app.inject('/account/internal/v1/users/by-email?email=ada@x.io');
    expect(hit.json().id).toBe(1);
    const miss = await h.app.inject('/account/internal/v1/users/by-email?email=nobody@x.io');
    expect(miss.statusCode).toBe(200);
    expect(miss.body).toBe('');
  });

  it('GET billing/current-plan needs the forwarded JWT; free tier when no subscription', async () => {
    expect((await h.app.inject('/account/internal/v1/billing/current-plan')).statusCode).toBe(401);
    const res = await h.app.inject({ url: '/account/internal/v1/billing/current-plan', headers: await bearer(1) });
    expect(res.json()).toMatchObject({ id: null, name: 'FREE', maxProjects: 100, unlimitedAi: false });
  });
});

describe('subscriptions and billing', () => {
  it('/api/me/subscription: all-null body without a subscription, requires auth', async () => {
    expect((await h.app.inject('/account/api/me/subscription')).statusCode).toBe(401);
    const res = await h.app.inject({ url: '/account/api/me/subscription', headers: await bearer(1) });
    expect(res.json()).toEqual({ plan: null, status: null, currentPeriodEnd: null, tokensUsedThisCycle: null });
  });

  it('checkout builds the Stripe session like the Java code', async () => {
    await signup({ username: 'ada@x.io', name: 'Ada', password: 'secret1' });
    const res = await h.app.inject({
      method: 'POST', url: '/account/api/payments/checkout', headers: await bearer(1), payload: { planId: 1 },
    });
    expect(res.json()).toEqual({ checkoutUrl: 'https://stripe.test/checkout' });
    expect(h.checkoutCalls[0]).toMatchObject({
      mode: 'subscription',
      line_items: [{ price: 'price_pro', quantity: 1 }],
      customer_email: 'ada@x.io',
      metadata: { user_id: '1', plan_id: '1' },
      success_url: 'http://front.test/success.html?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'http://front.test/cancel.html',
      subscription_data: { billing_mode: { type: 'flexible' } },
    });
  });

  it('checkout with unknown plan -> 404; portal without customer -> 400', async () => {
    await signup({ username: 'ada@x.io', name: 'Ada', password: 'secret1' });
    const headers = await bearer(1);
    const nf = await h.app.inject({ method: 'POST', url: '/account/api/payments/checkout', headers, payload: { planId: 77 } });
    expect(nf.statusCode).toBe(404);
    expect(nf.json().message).toBe('Plan with id 77');
    const portal = await h.app.inject({ method: 'POST', url: '/account/api/payments/portal', headers });
    expect(portal.statusCode).toBe(400);
    expect(portal.json().message).toBe('User does not have a Stripe Customer Id, UserId:1');
  });

  it('portal uses the stored Stripe customer', async () => {
    await signup({ username: 'ada@x.io', name: 'Ada', password: 'secret1' });
    h.users.rows[0]!.stripeCustomerId = 'cus_1';
    const res = await h.app.inject({ method: 'POST', url: '/account/api/payments/portal', headers: await bearer(1) });
    expect(res.json()).toEqual({ portalUrl: 'https://stripe.test/portal' });
    expect(h.portalCalls[0]).toEqual({ customer: 'cus_1', return_url: 'http://front.test' });
  });
});

describe('Stripe webhook', () => {
  const post = (event: unknown, tamper = false) => {
    const { payload, headers } = signedWebhook(event);
    return h.app.inject({
      method: 'POST', url: '/account/webhooks/payment', headers, payload: tamper ? payload + ' ' : payload,
    });
  };
  const checkoutCompleted = (): Partial<Stripe.Event> => ({
    id: 'evt_1', type: 'checkout.session.completed',
    data: { object: { id: 'cs_1', subscription: 'sub_1', customer: 'cus_1', metadata: { user_id: '1', plan_id: '1' } } },
  } as never);

  beforeEach(async () => {
    await signup({ username: 'ada@x.io', name: 'Ada', password: 'secret1' });
  });

  it('rejects a bad signature and a missing header with 400', async () => {
    expect((await post(checkoutCompleted(), true)).statusCode).toBe(400);
    const missing = await h.app.inject({
      method: 'POST', url: '/account/webhooks/payment', headers: { 'content-type': 'application/json' }, payload: '{}',
    });
    expect(missing.statusCode).toBe(400);
  });

  it('checkout.session.completed stores the customer id and creates an INCOMPLETE subscription (idempotent)', async () => {
    expect((await post(checkoutCompleted())).statusCode).toBe(200);
    expect((await post(checkoutCompleted())).statusCode).toBe(200);
    expect(h.users.rows[0]!.stripeCustomerId).toBe('cus_1');
    expect(h.subs.rows).toHaveLength(1);
    expect(h.subs.rows[0]).toMatchObject({ status: 'INCOMPLETE', stripeSubscriptionId: 'sub_1' });
  });

  it('customer.subscription.updated activates the subscription and switches plan by price', async () => {
    await post(checkoutCompleted());
    await post({
      id: 'evt_2', type: 'customer.subscription.updated',
      data: { object: { id: 'sub_1', status: 'active', cancel_at_period_end: true, items: { data: [
        { price: { id: 'price_max' }, current_period_start: 1_700_000_000, current_period_end: 1_702_592_000 },
      ] } } },
    });
    expect(h.subs.rows[0]).toMatchObject({ status: 'ACTIVE', cancelAtPeriodEnd: true });
    expect(h.subs.rows[0]!.plan.name).toBe('MAX');
    expect(h.subs.rows[0]!.currentPeriodEnd?.toISOString()).toBe('2023-12-14T22:13:20.000Z');

    const res = await h.app.inject({ url: '/account/api/me/subscription', headers: await bearer(1) });
    expect(res.json()).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: '2023-12-14T22:13:20.000Z', plan: { name: 'MAX' } });
  });

  it('invoice.paid renews (and persists, unlike Java); payment_failed marks PAST_DUE; deleted cancels', async () => {
    await post(checkoutCompleted());
    h.retrievable['sub_1'] = { id: 'sub_1', items: { data: [{ current_period_start: 1_700_000_000, current_period_end: 1_702_592_000 }] } } as never;
    const invoice = (type: string) => ({
      id: 'evt', type, data: { object: { id: 'in_1', parent: { subscription_details: { subscription: 'sub_1' } } } },
    });
    await post(invoice('invoice.paid'));
    expect(h.subs.rows[0]!.status).toBe('ACTIVE');
    expect(h.subs.rows[0]!.currentPeriodEnd).toBeInstanceOf(Date);

    await post(invoice('invoice.payment_failed'));
    expect(h.subs.rows[0]!.status).toBe('PAST_DUE');

    await post({ id: 'evt', type: 'customer.subscription.deleted', data: { object: { id: 'sub_1' } } });
    expect(h.subs.rows[0]!.status).toBe('CANCELED');
  });

  it('ignores unknown event types', async () => {
    expect((await post({ id: 'e', type: 'charge.refunded', data: { object: {} } })).statusCode).toBe(200);
  });
});
