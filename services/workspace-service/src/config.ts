import { z } from 'zod';
import { baseEnvShape, loadEnv } from '@lovable/common';

export const envSchema = z.object({
  ...baseEnvShape,
  PORT: z.coerce.number().int().positive().default(9020),
  CONTEXT_PATH: z.string().default('/workspace'),
  DATABASE_URL: z.string().min(1),

  /** Feign `ACCOUNT_SERVICE_URI` + `path = "/account"`. */
  ACCOUNT_SERVICE_URL: z.string().default('http://localhost:9050'),
  ACCOUNT_CONTEXT_PATH: z.string().default('/account'),

  REDIS_URL: z.string().default('redis://localhost:6379'),
  /** comma separated, Java `spring.kafka.bootstrap-servers` */
  KAFKA_BROKERS: z.string().default('localhost:29092'),

  /** Java `minio.*` → vendor-neutral S3 settings (RustFS by default; any S3 endpoint works) */
  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_ACCESS_KEY: z.string().default('rustfsadmin'),
  S3_SECRET_KEY: z.string().default('rustfsadmin'),
  S3_REGION: z.string().default('us-east-1'),
  S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  S3_PROJECT_BUCKET: z.string().default('projects'),
  S3_TEMPLATE_BUCKET: z.string().default('starter-projects'),
  TEMPLATE_NAME: z.string().default('react-vite-tailwind-daisyui-starter'),

  /** Java `app.preview.*` */
  PREVIEW_NAMESPACE: z.string().default('shuttle-apps'),
  PREVIEW_DOMAIN: z.string().default('localhost'),
  PREVIEW_PROXY_PORT: z.string().default('8090'),
});

export type Config = z.infer<typeof envSchema>;
export const loadConfig = (): Config => loadEnv(envSchema);
