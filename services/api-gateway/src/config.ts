import { z } from 'zod';
import { baseEnvShape, envList, loadEnv } from '@lovable/common';

export const envSchema = z.object({
  ...baseEnvShape,
  PORT: z.coerce.number().int().positive().default(8080),

  /** Upstream services (Java routes used `lb://` via Eureka; k8s Service URLs in production). */
  ACCOUNT_SERVICE_URL: z.string().default('http://localhost:9050'),
  WORKSPACE_SERVICE_URL: z.string().default('http://localhost:9020'),
  INTELLIGENCE_SERVICE_URL: z.string().default('http://localhost:9030'),

  /**
   * Optional public prefix. Java exposed `/api/v1/<service>/**` (StripPrefix=2). Empty = routes are
   * `/account/**`, `/workspace/**`, `/intelligence/**`; set `/api/v1` to reproduce the Java URLs.
   */
  API_PREFIX: z.string().default(''),

  /** Java `app.security.public-routes` (decided: only account auth + webhooks). Ant patterns, prefix excluded. */
  PUBLIC_ROUTES: envList(['/account/auth/**', '/account/webhooks/**']),

  /** Java CorsConfig origins (doprogram.xyz + localhost:5173) plus the local variants the new frontend/ uses. Add https origins here when the site gets TLS. */
  CORS_ORIGINS: envList([
    'http://doprogram.xyz',
    'http://www.doprogram.xyz',
    'http://localhost:5173', // frontend/ dev server (vite)
    'http://127.0.0.1:5173',
    'http://localhost:4173', // frontend/ `vite preview`
  ]),
});

export type Config = z.output<typeof envSchema>;
export const loadConfig = (): Config => loadEnv(envSchema);
