import { Redis } from 'ioredis';
import pino from 'pino';
import { z } from 'zod';
import { loadEnv } from '@lovable/common';
import { createPreviewServer } from './proxy.js';

const config = loadEnv(
  z.object({
    /** original: `PORT || 80`; our decided local default is 8090 (= PREVIEW_PROXY_PORT in workspace-service). */
    PORT: z.coerce.number().int().positive().default(8090),
    REDIS_URL: z.string().default('redis://localhost:6379'),
    LOG_LEVEL: z.string().default('info'),
  }),
);

const log = pino({ level: config.LOG_LEVEL });
const redis = new Redis(config.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  retryStrategy: (times) => {
    const delay = Math.min(times * 50, 2000);
    log.warn(`Redis connection failed. Retrying in ${delay}ms...`);
    return delay;
  },
});
redis.on('error', (err) => log.error(`Redis Client Error: ${err.message}`));
redis.on('connect', () => log.info(`Connected to Redis at ${config.REDIS_URL.replace(/\/\/[^@/]*@/, '//***@')}`));

const server = createPreviewServer({
  lookup: (hostname) => redis.get(`route:${hostname}`),
  log: { info: (m) => log.info(m), warn: (m) => log.warn(m), error: (m) => log.error(m) },
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    server.close();
    redis.disconnect();
    process.exit(0);
  });
}
server.listen(config.PORT, () => log.info(`Wildcard Proxy Active on Port ${config.PORT}`));
