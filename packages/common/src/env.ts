import { existsSync } from 'node:fs';
import { z } from 'zod';

/** String env var -> boolean ("true"/"1"/"yes"). */
export const envBool = (defaultValue: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? defaultValue : /^(true|1|yes|on)$/i.test(v)));

/** Comma-separated env var -> string[]. */
export const envList = (defaultValue: string[] = []) =>
  z
    .string()
    .optional()
    .transform((v) =>
      v === undefined || v.trim() === ''
        ? defaultValue
        : v
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
    );

/**
 * Validates `process.env` against a zod schema at startup. Loads `.env` (if present) first using
 * Node's built-in loader; real environment variables always win.
 */
export function loadEnv<S extends z.ZodType>(schema: S, source: NodeJS.ProcessEnv = process.env): z.output<S> {
  if (source === process.env && existsSync('.env')) process.loadEnvFile('.env');
  const result = schema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}

/** Variables every service needs. Spread into each service's own schema. */
export const baseEnvShape = {
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive(),
  LOG_LEVEL: z.string().default('info'),
  /** Java `jwt.secretKey` (k8s secret key JWT_SECRET). */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 bytes (HMAC-SHA256 key size)'),
  /** Optional shared secret for /internal/** calls. */
  INTERNAL_API_KEY: z.string().optional(),
};
