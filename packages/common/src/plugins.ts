import { randomUUID } from 'node:crypto';
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyPluginAsync,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import {
  BadRequestError,
  ForbiddenError,
  HttpError,
  UnauthorizedError,
  buildApiError,
  STATUS_CODES,
} from './errors.js';
import { ProjectPermission, type ProjectPermissionName } from './enums.js';
import type { ApiFieldError, HttpStatusName } from './errors.js';
import { extractBearer, verifyAccessToken, type JwtUser } from './jwt.js';
import type { CallContext } from './http-client.js';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by the auth hook when a valid Bearer token is present (JwtAuthFilter). */
    user?: JwtUser;
    /** The raw Authorization header, forwarded on service-to-service calls. */
    authHeader?: string;
  }
}

/** `requireAuth` preHandler: replaces `.anyRequest().authenticated()` + `AuthUtil.getCurrentUserId()`. */
export async function requireAuth(request: FastifyRequest): Promise<void> {
  if (!request.user) throw new UnauthorizedError('Full authentication is required');
}

/** Typed accessor (never undefined after requireAuth). */
export function currentUser(request: FastifyRequest): JwtUser {
  if (!request.user) throw new UnauthorizedError('Full authentication is required');
  return request.user;
}

export type ProjectPermissionCheck = (args: {
  projectId: number;
  userId: number;
  permission: ProjectPermission;
  request: FastifyRequest;
}) => Promise<boolean>;

/**
 * Port of `@PreAuthorize("@security.canEditProject(#projectId)")`: `requireProjectPermission('EDIT', check)`.
 * workspace-service checks its own DB; intelligence-service passes a check that calls workspace over HTTP.
 * Reads the project id from the route param `paramName` and answers 403 when the check fails.
 */
export function requireProjectPermission(
  permission: ProjectPermissionName,
  check: ProjectPermissionCheck,
  paramName = 'projectId',
) {
  return async (request: FastifyRequest): Promise<void> => {
    const user = currentUser(request);
    const raw = (request.params as Record<string, string | undefined> | undefined)?.[paramName];
    const projectId = Number(raw);
    if (!Number.isSafeInteger(projectId)) throw new BadRequestError(`Invalid project id: ${raw}`);
    const allowed = await check({ projectId, userId: user.userId, permission: ProjectPermission[permission], request });
    if (!allowed) throw new ForbiddenError();
  };
}

export const callContext =(request: FastifyRequest): CallContext => ({
  authorization: request.authHeader,
  requestId: request.id,
});

function toFieldName(instancePath: string): string {
  return instancePath.replace(/^\//, '').replaceAll('/', '.');
}

/** Shared Fastify error handler = GlobalExceptionalHandler. */
export function errorHandler(this: FastifyInstance, err: FastifyError, request: FastifyRequest, reply: FastifyReply) {
  let status: HttpStatusName = 'INTERNAL_SERVER_ERROR';
  let message = 'Internal server error';
  let errors: ApiFieldError[] | undefined;

  if (err instanceof HttpError) {
    status = err.status;
    message = err.message;
  } else if (hasZodFastifySchemaValidationErrors(err) || (err.validation && err.validation.length > 0)) {
    status = 'BAD_REQUEST';
    message = 'Input Validation Failed';
    errors = (err.validation ?? []).map((v) => ({
      field: toFieldName(v.instancePath ?? ''),
      message: v.message ?? 'invalid',
    }));
  } else if (isResponseSerializationError(err)) {
    request.log.error({ err }, 'response serialization failed');
  } else if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
    // Fastify's own client errors (malformed JSON, unsupported media type, ...).
    status = err.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST';
    message = err.message;
  }

  const code = STATUS_CODES[status];
  if (code >= 500) request.log.error({ err }, 'request failed');
  else request.log.warn({ status, message }, 'request rejected');
  return reply.status(code).send(buildApiError(status, message, errors));
}

export interface AppOptions {
  serviceName: string;
  /** Spring `server.servlet.context-path` equivalent, e.g. "/workspace". Routes are mounted under it. */
  contextPath: string;
  jwtSecret: string;
  routes: FastifyPluginAsync;
  logLevel?: string;
  internalApiKey?: string | undefined;
  /** `/ready` checks, e.g. { postgres: () => prisma.$queryRaw`SELECT 1` }. */
  readiness?: Record<string, () => Promise<unknown>>;
  fastifyOptions?: FastifyServerOptions;
}

/** Builds a Fastify app wired the same way for every service. */
export async function buildApp(opts: AppOptions) {
  const app = Fastify({
    logger: opts.logLevel === 'silent' ? false : { level: opts.logLevel ?? 'info' },
    requestIdHeader: 'x-request-id',
    genReqId: () => randomUUID(),
    // Joining a Kafka consumer group can wait for a previous (killed) member's session to expire (kafkajs: 30s),
    // which is longer than avvio's 10s default and crashed restarts with 'Plugin did not start in time'.
    pluginTimeout: 90_000,
    ...opts.fastifyOptions,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(errorHandler);

  // Spring accepts POST/PATCH with `Content-Type: application/json` and an empty body (e.g. /deploy,
  // /api/payments/portal); Fastify's default parser answers 400. Treat an empty body as "no body".
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = body as string;
    if (text.trim() === '') return done(null, undefined);
    try {
      done(null, JSON.parse(text));
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      err.statusCode = 400;
      done(err, undefined);
    }
  });
  app.setNotFoundHandler((request, reply) =>
    reply.status(404).send(buildApiError('NOT_FOUND', `No route for ${request.method} ${request.url}`)),
  );

  app.decorateRequest('user');
  app.decorateRequest('authHeader');
  app.addHook('onRequest', async (request) => {
    // JwtAuthFilter: act only on `Authorization: Bearer ...`; an invalid token is a 401.
    const header = request.headers.authorization;
    const token = extractBearer(header);
    if (token === undefined) return;
    request.user = await verifyAccessToken(token, opts.jwtSecret);
    request.authHeader = header;
  });
  app.addHook('onRequest', async (request) => {
    if (opts.internalApiKey && request.url.includes('/internal/')) {
      if (request.headers['x-internal-api-key'] !== opts.internalApiKey) {
        throw new UnauthorizedError('Missing or invalid internal API key');
      }
    }
  });
  app.addHook('onSend', async (request, reply) => {
    void reply.header('x-request-id', request.id);
  });

  // Health: /health (liveness), /ready (dependencies), plus the old Spring actuator path for existing probes.
  const live = async () => ({ status: 'UP' });
  app.get('/health', live);
  app.get(`${opts.contextPath}/actuator/health`, live);
  app.get('/ready', async (_request, reply) => {
    const checks: Record<string, string> = {};
    let ok = true;
    for (const [name, check] of Object.entries(opts.readiness ?? {})) {
      try {
        await check();
        checks[name] = 'UP';
      } catch (e) {
        ok = false;
        checks[name] = `DOWN: ${e instanceof Error ? e.message : String(e)}`;
      }
    }
    return reply.status(ok ? 200 : 503).send({ status: ok ? 'UP' : 'DOWN', checks });
  });

  await app.register(opts.routes, { prefix: opts.contextPath });
  return app;
}
