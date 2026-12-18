import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  PlanDtoSchema,
  ResourceNotFoundError,
  UserDtoSchema,
  currentUser,
  requireAuth,
} from '@lovable/common';
import {
  AuthResponseSchema,
  CheckoutRequestSchema,
  CheckoutResponseSchema,
  LoginRequestSchema,
  PortalResponseSchema,
  SignUpRequestSchema,
  SubscriptionResponseSchema,
} from '../schemas.js';
import type { AuthService } from '../services/auth-service.js';
import type { PaymentService } from '../services/payment-service.js';
import type { SubscriptionService } from '../services/subscription-service.js';
import type { UserRepository } from '../repositories/types.js';

export interface AccountDeps {
  auth: AuthService;
  subscriptions: SubscriptionService;
  payments: PaymentService;
  users: UserRepository;
}

/** Routes (relative to CONTEXT_PATH). Public: /auth/**, /webhooks/**, /internal/** (same as AccountSecurityConfig). */
export const accountRoutes =
  (deps: AccountDeps): FastifyPluginAsync =>
  async (instance) => {
    const app = instance.withTypeProvider<ZodTypeProvider>();

    // ---- AuthController ----
    app.post('/auth/signup', { schema: { body: SignUpRequestSchema, response: { 200: AuthResponseSchema } } }, (req) =>
      deps.auth.signUp(req.body),
    );
    app.post('/auth/login', { schema: { body: LoginRequestSchema, response: { 200: AuthResponseSchema } } }, (req) =>
      deps.auth.login(req.body),
    );

    // ---- BillingController (JWT required) ----
    app.get(
      '/api/me/subscription',
      { preHandler: requireAuth, schema: { response: { 200: SubscriptionResponseSchema } } },
      (req) => deps.subscriptions.getCurrentSubscription(currentUser(req).userId),
    );
    app.post(
      '/api/payments/checkout',
      { preHandler: requireAuth, schema: { body: CheckoutRequestSchema, response: { 200: CheckoutResponseSchema } } },
      (req) => deps.payments.createCheckoutSessionUrl(currentUser(req).userId, req.body.planId),
    );
    app.post(
      '/api/payments/portal',
      { preHandler: requireAuth, schema: { response: { 200: PortalResponseSchema } } },
      (req) => deps.payments.openCustomerPortal(currentUser(req).userId),
    );

    // ---- InternalAccountController ----
    app.get(
      '/internal/v1/users/:id',
      { schema: { params: z.object({ id: z.coerce.number().int() }), response: { 200: UserDtoSchema } } },
      async (req) => {
        const user = await deps.users.findById(req.params.id);
        if (!user) throw new ResourceNotFoundError('User', req.params.id);
        return { id: user.id, username: user.username ?? '', name: user.name };
      },
    );
    // Optional<UserDto>: 200 with an empty body when no user matches (what Spring did).
    app.get('/internal/v1/users/by-email', { schema: { querystring: z.object({ email: z.string() }) } }, async (req, reply) => {
      const user = await deps.users.findByUsernameIgnoreCase(req.query.email);
      if (!user) return reply.status(200).send();
      return reply.send({ id: user.id, username: user.username ?? '', name: user.name });
    });
    // Uses the *forwarded* JWT's user (Feign copied the caller's bearer token).
    app.get(
      '/internal/v1/billing/current-plan',
      { preHandler: requireAuth, schema: { response: { 200: PlanDtoSchema } } },
      (req) => deps.subscriptions.getCurrentPlan(currentUser(req).userId),
    );

    // ---- Stripe webhook: needs the RAW body, so it lives in its own encapsulated scope ----
    await instance.register(async (scope) => {
      scope.removeContentTypeParser('application/json');
      scope.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));
      scope
        .withTypeProvider<ZodTypeProvider>()
        .post(
          '/webhooks/payment',
          { schema: { headers: z.looseObject({ 'stripe-signature': z.string() }) } },
          async (req, reply) => {
            await deps.payments.handleWebhook(req.body as Buffer, req.headers['stripe-signature']);
            return reply.status(200).send();
          },
        );
    });
  };
