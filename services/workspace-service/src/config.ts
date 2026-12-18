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

  /** Java `minio.url`, `minio.access-key`, `minio.secret-key`, `minio.project-bucket` */
  MINIO_URL: z.string().default('http://localhost:9000'),
  MINIO_ACCESS_KEY: z.string().default('minioadmin'),
  MINIO_SECRET_KEY: z.string().default('minioadmin'),
  MINIO_PROJECT_BUCKET: z.string().default('projects'),
  MINIO_TEMPLATE_BUCKET: z.string().default('starter-projects'),
  TEMPLATE_NAME: z.string().default('react-vite-tailwind-daisyui-starter'),

  /** Java `app.preview.*` */
  PREVIEW_NAMESPACE: z.string().default('shuttle-apps'),
  PREVIEW_DOMAIN: z.string().default('localhost'),
  PREVIEW_PROXY_PORT: z.string().default('8090'),
});

export type Config = z.infer<typeof envSchema>;
export const loadConfig = (): Config => loadEnv(envSchema);
