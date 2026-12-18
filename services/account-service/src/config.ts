import { z } from 'zod';
import { baseEnvShape, loadEnv } from '@lovable/common';

export const envSchema = z.object({
  ...baseEnvShape,
  PORT: z.coerce.number().int().positive().default(9050),
  /** Spring `server.servlet.context-path`. */
  CONTEXT_PATH: z.string().default('/account'),
  DATABASE_URL: z.string().min(1),
  /** Java `stripe.api.secret` */
  STRIPE_API_KEY: z.string().min(1),
  /** Java `stripe.webhook.secret` */
  STRIPE_WEBHOOK_SECRET: z.string().min(1),
  /** Java `app.frontend.url` — base for checkout success/cancel and portal return URLs. */
  APP_FRONTEND_URL: z.string().min(1),
  /** Plan reported to other services for users with no subscription (Java returned null → NPE downstream). */
  FREE_TIER_NAME: z.string().default('FREE'),
  FREE_TIER_MAX_PROJECTS: z.coerce.number().int().default(100),
  FREE_TIER_MAX_TOKENS_PER_DAY: z.coerce.number().int().default(100_000),
});

export type Config = z.infer<typeof envSchema>;

export const loadConfig = (): Config => loadEnv(envSchema);
