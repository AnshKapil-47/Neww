import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signAccessToken } from '@lovable/common';
import { buildGateway } from '../src/app.js';

const SECRET = 'g'.repeat(40);
const ORIGIN = 'http://localhost:5173';

/** Echo upstream; /<svc>/chat/stream emits SSE slowly so we can check it is not buffered. */
function upstream(name: string) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (req.url?.endsWith('/chat/stream')) {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('data:{"text":"a"}\n\n');
        setTimeout(() => {
          res.write('data:{"text":"b"}\n\n');
          res.end();
        }, 150);
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json', 'x-upstream': name });
      res.end(JSON.stringify({ name, method: req.method, url: req.url, auth: req.headers.authorization ?? null, body }));
    });
  });
  return new Promise<{ server: http.Server; url: string }>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })),
  );
}

let ups: Awaited<ReturnType<typeof upstream>>[];
const token = () => signAccessToken({ userId: 1, username: 'a@b.c', name: 'A' }, SECRET);

async function gateway(apiPrefix = '', upstreams?: { account: string; workspace: string; intelligence: string }) {
  return buildGateway({
    jwtSecret: SECRET,
    upstreams: upstreams ?? { account: ups[0]!.url, workspace: ups[1]!.url, intelligence: ups[2]!.url },
    apiPrefix,
    publicRoutes: ['/account/auth/**', '/account/webhooks/**'],
    corsOrigins: ['http://doprogram.xyz', 'http://www.doprogram.xyz', ORIGIN],
    logLevel: 'silent',
  });
}

beforeAll(async () => {
  ups = await Promise.all([upstream('account'), upstream('workspace'), upstream('intelligence')]);
});
afterAll(() => ups.forEach((u) => u.server.close()));

describe('routing + auth', () => {
  it('public routes pass without a token (and keep their context path upstream)', async () => {
    const app = await gateway();
    const res = await app.inject({ method: 'POST', url: '/account/auth/login?x=1', payload: { a: 1 } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ name: 'account', method: 'POST', url: '/account/auth/login?x=1', body: '{"a":1}' });
    expect((await app.inject({ method: 'POST', url: '/account/webhooks/stripe', payload: 'x' })).statusCode).toBe(200);
  });

  it('protected routes: 401 ApiError JSON without / with malformed / with bad token', async () => {
    const app = await gateway();
    for (const headers of [{}, { authorization: 'Basic abc' }, { authorization: 'Bearer nope' }]) {
      const res = await app.inject({ method: 'GET', url: '/workspace/projects', headers });
      expect(res.statusCode).toBe(401);
      expect(res.headers['content-type']).toContain('application/json');
      expect(res.json()).toMatchObject({ status: 'UNAUTHORIZED', timestamp: expect.any(String) });
    }
    expect((await app.inject({ method: 'GET', url: '/workspace/projects' })).json().message).toBe('Missing or invalid Authorization header');
  });

  it('expired / wrong-secret tokens are rejected', async () => {
    const app = await gateway();
    const old = await signAccessToken({ userId: 1, username: 'a', name: null }, SECRET, new Date(Date.now() - 3 * 3600_000));
    const other = await signAccessToken({ userId: 1, username: 'a', name: null }, 'z'.repeat(40));
    for (const t of [old, other]) {
      expect((await app.inject({ method: 'GET', url: '/account/billing', headers: { authorization: `Bearer ${t}` } })).statusCode).toBe(401);
    }
  });

  it('valid token routes by service and forwards Authorization and the body unchanged', async () => {
    const app = await gateway();
    const authorization = `Bearer ${await token()}`;
    for (const svc of ['account', 'workspace', 'intelligence']) {
      const res = await app.inject({ method: 'PUT', url: `/${svc}/things/1`, headers: { authorization }, payload: { k: 'v' } });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ name: svc, method: 'PUT', url: `/${svc}/things/1`, auth: authorization, body: '{"k":"v"}' });
    }
  });

  it('empty-body POST with a JSON content type is forwarded (Spring accepted it)', async () => {
    const app = await gateway();
    const res = await app.inject({ method: 'POST', url: '/workspace/projects/1/deploy', headers: { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' } });
    expect(res.statusCode).toBe(200);
  });

  it('unknown path => 404 ApiError (after auth)', async () => {
    const app = await gateway();
    const res = await app.inject({ method: 'GET', url: '/nope', headers: { authorization: `Bearer ${await token()}` } });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ status: 'NOT_FOUND' });
  });

  it('upstream down => 502 ApiError', async () => {
    const app = await gateway('', { account: 'http://127.0.0.1:1', workspace: ups[1]!.url, intelligence: ups[2]!.url });
    // light-my-request rejects on this path, so use a real socket
    await app.listen({ port: 0, host: '127.0.0.1' });
    const res = await fetch(`http://127.0.0.1:${(app.server.address() as AddressInfo).port}/account/auth/login`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ status: 'BAD_GATEWAY' });
    await app.close();
  });

  it('/health is open', async () => {
    expect((await (await gateway()).inject({ url: '/health' })).json()).toEqual({ status: 'UP' });
  });
});

describe('API_PREFIX=/api/v1 reproduces the Java URLs (StripPrefix=2)', () => {
  it('routes, public matching and 401s work under the prefix', async () => {
    const app = await gateway('/api/v1');
    const pub = await app.inject({ method: 'POST', url: '/api/v1/account/auth/signup', payload: {} });
    expect(pub.json()).toMatchObject({ name: 'account', url: '/account/auth/signup' });
    expect((await app.inject({ method: 'GET', url: '/api/v1/workspace/projects' })).statusCode).toBe(401);
    const ok = await app.inject({ method: 'GET', url: '/api/v1/workspace/projects', headers: { authorization: `Bearer ${await token()}` } });
    expect(ok.json()).toMatchObject({ name: 'workspace', url: '/workspace/projects' });
    expect((await app.inject({ method: 'GET', url: '/workspace/projects' })).statusCode).toBe(401); // unprefixed path is not a route
  });
});

describe('CORS (Java CorsConfig)', () => {
  it('preflight is answered before auth: origin, credentials, methods, max-age, reflected headers', async () => {
    const app = await gateway();
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/workspace/projects',
      headers: { origin: ORIGIN, 'access-control-request-method': 'DELETE', 'access-control-request-headers': 'authorization,content-type,x-custom' },
    });
    expect(res.statusCode).toBeLessThan(300);
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['access-control-max-age']).toBe('3600');
    expect(res.headers['access-control-allow-methods']).toBe('GET, POST, PUT, PATCH, DELETE, OPTIONS');
    expect(res.headers['access-control-allow-headers']).toBe('authorization,content-type,x-custom');
  });

  it('disallowed origin gets no CORS headers; allowed origin gets them on real responses too', async () => {
    const app = await gateway();
    const bad = await app.inject({ method: 'POST', url: '/account/auth/login', headers: { origin: 'http://evil.example' }, payload: {} });
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
    const good = await app.inject({ method: 'POST', url: '/account/auth/login', headers: { origin: 'http://doprogram.xyz' }, payload: {} });
    expect(good.headers['access-control-allow-origin']).toBe('http://doprogram.xyz');
    const denied = await app.inject({ method: 'GET', url: '/workspace/x', headers: { origin: ORIGIN } });
    expect(denied.statusCode).toBe(401);
    expect(denied.headers['access-control-allow-origin']).toBe(ORIGIN); // so the browser can read the 401
    expect(denied.headers['access-control-expose-headers']).toContain('x-request-id');
  });
});

describe('SSE passthrough', () => {
  it('streams frames incrementally (not buffered) over a real socket', async () => {
    const app = await gateway();
    await app.listen({ port: 0, host: '127.0.0.1' });
    const port = (app.server.address() as AddressInfo).port;
    const res = await fetch(`http://127.0.0.1:${port}/intelligence/chat/stream`, {
      method: 'POST',
      headers: { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' },
      body: '{}',
    });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader();
    const t0 = Date.now();
    const first = new TextDecoder().decode((await reader.read()).value);
    expect(first).toBe('data:{"text":"a"}\n\n');
    expect(Date.now() - t0).toBeLessThan(120); // arrived before the upstream finished
    const rest = new TextDecoder().decode((await reader.read()).value);
    expect(rest).toBe('data:{"text":"b"}\n\n');
    await app.close();
  });
});
