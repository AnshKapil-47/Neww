import { randomUUID } from 'node:crypto';
import cors from '@fastify/cors';
import proxy from '@fastify/http-proxy';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import {
  UnauthorizedError,
  antMatch,
  buildApiError,
  errorHandler,
  extractBearer,
  validateToken,
} from '@lovable/common';

export interface GatewayOptions {
  jwtSecret: string;
  upstreams: { account: string; workspace: string; intelligence: string };
  apiPrefix: string;
  publicRoutes: string[];
  corsOrigins: string[];
  logLevel?: string;
  /** test hook */
  fetchTimeoutMs?: number;
}

const SERVICES = ['account', 'workspace', 'intelligence'] as const;

/** Normalises "", "/", "api/v1" and "/api/v1/" to "" or "/api/v1". */
export function normalizePrefix(p: string): string {
  const t = p.trim().replace(/^\/+|\/+$/g, '');
  return t === '' ? '' : `/${t}`;
}

/**
 * Port of the Spring Cloud Gateway: GatewayJwtAuthFilter (order -1) + routes + CorsWebFilter.
 * Route: `<apiPrefix>/<service>/**` -> `<upstream>/<service>/**` (the upstream context path is the service name).
 */
export async function buildGateway(opts: GatewayOptions): Promise<FastifyInstance> {
  const prefix = normalizePrefix(opts.apiPrefix);
  const app = Fastify({
    logger: opts.logLevel === 'silent' ? false : { level: opts.logLevel ?? 'info' },
    requestIdHeader: 'x-request-id',
    genReqId: () => randomUUID(),
  });
  app.setErrorHandler(function (err: FastifyError, request, reply) {
    // Connection-level failures talking to a service (down, reset, timeout) => 502 like Spring Cloud Gateway.
    const code = (err as { code?: string }).code ?? '';
    if (/^(ECONNREFUSED|ECONNRESET|ENOTFOUND|EHOSTUNREACH|ETIMEDOUT|UND_ERR_|FST_REPLY_FROM)/.test(code)) {
      request.log.error({ err }, 'upstream request failed');
      return reply.status(502).send(buildApiError('BAD_GATEWAY', 'Upstream service is unavailable'));
    }
    return errorHandler.call(this, err, request, reply);
  });
  app.setNotFoundHandler((request, reply) =>
    reply.status(404).send(buildApiError('NOT_FOUND', `No route for ${request.method} ${request.url}`)),
  );

  // CorsWebFilter: answers preflights itself, before authentication.
  await app.register(cors, {
    origin: opts.corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    // allowedHeaders omitted: the plugin reflects Access-Control-Request-Headers (== Java allowedHeaders "*")
    credentials: true,
    exposedHeaders: ['x-request-id'], // lets the frontend show a request id when reporting errors
    maxAge: 3600,
  });

  app.get('/health', async () => ({ status: 'UP' }));
  app.get('/ready', async () => ({ status: 'UP' }));

  // Global JWT filter. Matching is done on the path WITHOUT the public prefix, like the route patterns.
  app.addHook('onRequest', async (request, reply) => {
    void reply.header('x-request-id', request.id);
    if (request.method === 'OPTIONS') return; // preflight handled by the cors plugin
    const rawPath = request.url.split('?')[0] ?? '/';
    if (rawPath === '/health' || rawPath === '/ready') return;
    const path = prefix && rawPath.startsWith(prefix) ? rawPath.slice(prefix.length) || '/' : rawPath;
    if (opts.publicRoutes.some((pattern) => antMatch(pattern, path))) {
      request.log.info({ path }, 'public route, continue');
      return;
    }
    const header = request.headers.authorization;
    const token = extractBearer(header);
    if (token === undefined) {
      request.log.error({ path }, 'missing or invalid Authorization header');
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }
    try {
      await validateToken(token, opts.jwtSecret);
    } catch (e) {
      request.log.error({ path, reason: (e as Error).message }, 'JWT validation failed at gateway');
      throw e instanceof UnauthorizedError ? e : new UnauthorizedError((e as Error).message);
    }
  });

  for (const name of SERVICES) {
    await app.register(proxy, {
      upstream: opts.upstreams[name],
      prefix: `${prefix}/${name}`,
      rewritePrefix: `/${name}`,
      // SSE (/intelligence/chat/stream) must not be buffered nor time out.
      undici: { bodyTimeout: 0, headersTimeout: 0 },
    });
  }
  return app;
}
