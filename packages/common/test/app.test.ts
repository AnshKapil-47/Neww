import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ResourceNotFoundError, BadRequestError } from '../src/errors.js';
import { signAccessToken } from '../src/jwt.js';
import { buildApp, currentUser, requireAuth } from '../src/plugins.js';

const SECRET = 'k'.repeat(32);

const routes: FastifyPluginAsync = async (app) => {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  typed.get('/me', { preHandler: requireAuth }, async (req) => ({ id: currentUser(req).userId }));
  typed.get('/missing', async () => {
    throw new ResourceNotFoundError('Project', 9);
  });
  typed.get('/bad', async () => {
    throw new BadRequestError('nope');
  });
  typed.post('/echo', { schema: { body: z.object({ name: z.string().min(1) }) } }, async (req) => req.body);
  typed.post('/noop', async () => ({ ok: true }));
  typed.get('/boom', async () => {
    throw new Error('secret internals');
  });
};

const make = () => buildApp({ serviceName: 't', contextPath: '/svc', jwtSecret: SECRET, routes, logLevel: 'silent' });

describe('shared app: error shape and auth', () => {
  it('NOT_FOUND body matches Java ApiError', async () => {
    const app = await make();
    const res = await app.inject('/svc/missing');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ status: 'NOT_FOUND', message: 'Project with id 9' });
    expect(Date.parse(res.json().timestamp)).not.toBeNaN();
  });

  it('bad request', async () => {
    const res = await (await make()).inject('/svc/bad');
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ status: 'BAD_REQUEST', message: 'nope' });
  });

  it('validation failure -> 400 "Input Validation Failed" with field errors', async () => {
    const res = await (await make()).inject({ method: 'POST', url: '/svc/echo', payload: { name: '' } });
    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.message).toBe('Input Validation Failed');
    expect(body.errors[0].field).toBe('name');
  });

  it('accepts an empty JSON body (Spring did) but rejects malformed JSON with a 400 ApiError', async () => {
    const app = await make();
    const empty = await app.inject({ method: 'POST', url: '/svc/noop', headers: { 'content-type': 'application/json' } });
    expect(empty.statusCode).toBe(200);
    const bad = await app.inject({
      method: 'POST', url: '/svc/noop', headers: { 'content-type': 'application/json' }, payload: '{oops',
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toMatchObject({ status: 'BAD_REQUEST' });
  });

  it('unknown errors do not leak internals', async () => {
    const res = await (await make()).inject('/svc/boom');
    expect(res.statusCode).toBe(500);
    expect(res.json().message).toBe('Internal server error');
  });

  it('requires a valid JWT; bad token is 401', async () => {
    const app = await make();
    expect((await app.inject('/svc/me')).statusCode).toBe(401);
    expect((await app.inject({ url: '/svc/me', headers: { authorization: 'Bearer junk' } })).statusCode).toBe(401);
    const token = await signAccessToken({ userId: 5, username: 'a@b.c', name: 'A' }, SECRET);
    const ok = await app.inject({ url: '/svc/me', headers: { authorization: `Bearer ${token}` } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ id: 5 });
  });

  it('exposes /health, /ready and the legacy actuator path; echoes x-request-id', async () => {
    const app = await make();
    expect((await app.inject('/health')).json()).toEqual({ status: 'UP' });
    expect((await app.inject('/svc/actuator/health')).statusCode).toBe(200);
    const ready = await app.inject({ url: '/ready', headers: { 'x-request-id': 'abc' } });
    expect(ready.statusCode).toBe(200);
    expect(ready.headers['x-request-id']).toBe('abc');
  });
});
