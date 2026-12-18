import { z } from 'zod';
import { baseEnvShape, envBool, loadEnv } from '@lovable/common';

export const envSchema = z.object({
  ...baseEnvShape,
  PORT: z.coerce.number().int().positive().default(9030),
  CONTEXT_PATH: z.string().default('/intelligence'),
  DATABASE_URL: z.string().min(1),

  /** Feign `WORKSPACE_SERVICE_URI` + `path = "/workspace"`. */
  WORKSPACE_SERVICE_URL: z.string().default('http://localhost:9020'),
  WORKSPACE_CONTEXT_PATH: z.string().default('/workspace'),
  /** Feign `ACCOUNT_SERVICE_URI` + `path = "/account"` (only used for the daily token limit). */
  ACCOUNT_SERVICE_URL: z.string().default('http://localhost:9050'),
  ACCOUNT_CONTEXT_PATH: z.string().default('/account'),

  KAFKA_BROKERS: z.string().default('localhost:29092'),

  /** Replaces Spring AI / OpenRouter (`spring.ai.openai.*`). Never commit a real key. */
  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
  /** Java used `google/gemini-3-flash-preview` through OpenRouter; this is the native Gemini API id. */
  GEMINI_MODEL: z.string().default('gemini-3-flash-preview'),
  /** Java config repo: temperature 0.2. */
  GEMINI_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.2),
  /** Optional endpoint override (e2e tests point this at scripts/fake-gemini.mjs). Empty = the real Gemini API. */
  GEMINI_BASE_URL: z.string().optional(),
  /** Max model round-trips per request (tool loop). */
  MAX_TOOL_TURNS: z.coerce.number().int().min(1).max(20).default(8),

  /** Java had `usageService.checkDailyTokensUsage()` commented out; keep it off unless asked for. */
  ENFORCE_TOKEN_LIMITS: envBool(false),
  /** Time zone that defines "today" for usage_logs (Java used the JVM default zone). */
  USAGE_TIMEZONE: z.string().default('UTC'),
});

export type Config = z.output<typeof envSchema>;
export const loadConfig = (): Config => loadEnv(envSchema);
