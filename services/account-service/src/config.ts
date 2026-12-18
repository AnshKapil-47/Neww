import { z } from 'zod';
import { baseEnvShape, envBool, loadEnv } from '@lovable/common';

export const envSchema = z.object({
  ...baseEnvShape,
  PORT: z.coerce.number().int().positive().default(9050),
  /** Spring `server.servlet.context-path`. */
  CONTEXT_PATH: z.string().default('/account'),
  DATABASE_URL: z.string().min(1),
  /** Java `stripe.api.secret` */
  STRIPE_API_KEY: z.string().optional(),
  /** Java `stripe.webhook.secret` */
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  /** true = run without Stripe (local/test): signup, login and plans work, payment endpoints answer 503. */
  STRIPE_DISABLED: envBool(false),
  /** Java `app.frontend.url` — base for checkout success/cancel and portal return URLs. */
  APP_FRONTEND_URL: z.string().default('http://localhost:5173'),
  /** Plan reported to other services for users with no subscription (Java returned null → NPE downstream). */
  FREE_TIER_NAME: z.string().default('FREE'),
  FREE_TIER_MAX_PROJECTS: z.coerce.number().int().default(100),
  FREE_TIER_MAX_TOKENS_PER_DAY: z.coerce.number().int().default(100_000),
});

const checked = envSchema.superRefine((v, ctx) => {
  if (v.STRIPE_DISABLED) return;
  for (const k of ['STRIPE_API_KEY', 'STRIPE_WEBHOOK_SECRET'] as const) {
    if (!v[k]) ctx.addIssue({ code: 'custom', path: [k], message: 'required unless STRIPE_DISABLED=true' });
  }
});

export type Config = z.output<typeof envSchema>;

export const loadConfig = (): Config => loadEnv(checked);
