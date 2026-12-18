import http from 'node:http';
import { execSync } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { beforeAll, describe, expect, it } from 'vitest';

const G = process.env['E2E_GATEWAY'] ?? 'http://localhost:8080';
const REAL = process.env['E2E_GEMINI_MODE'] === 'real';
const run = Date.now();

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const j = async (res: Response) => (await res.json()) as Json;
const hdr = (token?: string, extra: Record<string, string> = {}) => ({
  'content-type': 'application/json',
  ...(token ? { authorization: `Bearer ${token}` } : {}),
  ...extra,
});
const api = (path: string, init: RequestInit & { token?: string } = {}) => {
  const { token, ...rest } = init;
  return fetch(`${G}${path}`, { ...rest, headers: { ...hdr(token), ...(rest.headers as Record<string, string> | undefined) } });
};
async function until<T>(fn: () => Promise<T | undefined | false>, what: string, ms = 20_000): Promise<T> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`timed out waiting for ${what}`);
}
async function signup(label: string) {
  const username = `${label}-${run}@e2e.example.com`;
  const res = await api('/account/auth/signup', { method: 'POST', body: JSON.stringify({ username, name: label, password: 'password123' }) });
  expect(res.status).toBe(200);
  return { username, token: (await j(res)).token as string };
}

const users = {} as { owner: Awaited<ReturnType<typeof signup>>; viewer: Awaited<ReturnType<typeof signup>>; stranger: Awaited<ReturnType<typeof signup>> };
let projectId = 0;

beforeAll(async () => {
  users.owner = await signup('owner');
  users.viewer = await signup('viewer');
  users.stranger = await signup('stranger');
});

describe('gateway + account', () => {
  it('rejects protected routes without a token (401 ApiError JSON) and lets /auth through', async () => {
    const res = await api('/workspace/projects');
    expect(res.status).toBe(401);
    expect(await j(res)).toMatchObject({ status: 'UNAUTHORIZED' });
    expect((await api('/workspace/projects', { token: 'garbage' })).status).toBe(401);
  });

  it('CORS preflight is answered by the gateway', async () => {
    const res = await fetch(`${G}/workspace/projects`, {
      method: 'OPTIONS',
      headers: { origin: 'http://localhost:5173', 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' },
    });
    expect(res.status).toBeLessThan(300);
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
  });

  it('login works, a wrong password does not; the JWT has the Java claims', async () => {
    const ok = await api('/account/auth/login', { method: 'POST', body: JSON.stringify({ username: users.owner.username, password: 'password123' }) });
    expect(ok.status).toBe(200);
    const bad = await api('/account/auth/login', { method: 'POST', body: JSON.stringify({ username: users.owner.username, password: 'wrong-password' }) });
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(bad.status).toBeLessThan(500);
    const claims = JSON.parse(Buffer.from(users.owner.token.split('.')[1]!, 'base64url').toString());
    expect(claims).toMatchObject({ sub: users.owner.username, name: 'owner' });
    expect(typeof claims.userId).toBe('string');
  });

  it('a user without a subscription gets a plan (free-tier fallback)', async () => {
    const res = await api('/account/api/me/subscription', { token: users.owner.token });
    expect(res.status).toBe(200);
  });

  it('payments are disabled in this run (STRIPE_DISABLED) and say so', async () => {
    const res = await api('/account/api/payments/portal', { method: 'POST', token: users.owner.token });
    expect([503, 400, 404]).toContain(res.status); // no Stripe customer / disabled gateway
  });
});

describe('workspace', () => {
  it('creates a project from the starter template and lists it as OWNER', async () => {
    const res = await api('/workspace/projects', { method: 'POST', token: users.owner.token, body: JSON.stringify({ name: 'E2E project' }) });
    expect(res.status).toBe(201);
    const p = await j(res);
    projectId = p.id;
    expect(p).toMatchObject({ name: 'E2E project' });

    const list = (await (await api('/workspace/projects', { token: users.owner.token })).json()) as Json[];
    expect(list.find((x) => x.id === projectId)).toMatchObject({ role: 'OWNER' });

    const tree = await j(await api(`/workspace/projects/${projectId}/files`, { token: users.owner.token }));
    const paths = (tree.files as { path: string }[]).map((f) => f.path);
    expect(paths).toEqual(expect.arrayContaining(['package.json', 'index.html', 'src/App.tsx']));
    const content = await api(`/workspace/projects/${projectId}/files/content?path=src/App.tsx`, { token: users.owner.token });
    expect(content.headers.get('content-type')).toContain('text/plain');
  });

  it('members: invite a viewer; strangers see nothing', async () => {
    const inv = await api(`/workspace/projects/${projectId}/members`, {
      method: 'POST',
      token: users.owner.token,
      body: JSON.stringify({ username: users.viewer.username, role: 'VIEWER' }),
    });
    expect(inv.status).toBe(201);
    expect(await j(inv)).toMatchObject({ projectRole: 'VIEWER', username: users.viewer.username });

    const viewerList = (await (await api('/workspace/projects', { token: users.viewer.token })).json()) as Json[];
    expect(viewerList.find((x) => x.id === projectId)).toMatchObject({ role: 'VIEWER' });
    expect((await api(`/workspace/projects/${projectId}/files`, { token: users.viewer.token })).status).toBe(200);
    expect((await api(`/workspace/projects/${projectId}/files`, { token: users.stranger.token })).status).toBe(403);
    expect((await api(`/workspace/projects/${projectId}/members`, { method: 'POST', token: users.viewer.token, body: JSON.stringify({ username: users.stranger.username, role: 'EDITOR' }) })).status).toBe(403);
  });

  it('deploy without a Kubernetes cluster fails cleanly with an ApiError (not a hang or crash)', async () => {
    const res = await api(`/workspace/projects/${projectId}/deploy`, { method: 'POST', token: users.owner.token });
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(await j(res)).toMatchObject({ status: expect.stringMatching(/^(INTERNAL_SERVER_ERROR|SERVICE_UNAVAILABLE)$/) });
  });
});

describe('intelligence (SSE through the gateway, Kafka saga, history)', () => {
  const stream = (token: string, message: string) =>
    api('/intelligence/chat/stream', { method: 'POST', token, body: JSON.stringify({ message, projectId }) });

  it('viewers and strangers cannot start a generation (needs EDIT)', async () => {
    expect((await stream(users.viewer.token, 'hi')).status).toBe(403);
    expect((await stream(users.stranger.token, 'hi')).status).toBe(403);
  });

  it('streams Spring-style SSE frames, then the file is stored by workspace-service via the saga', async () => {
    const res = await stream(users.owner.token, 'Change the App heading to Hello');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const raw = await res.text();
    const frames = raw.split('\n\n').filter(Boolean);
    expect(frames.length).toBeGreaterThan(0);
    let text = '';
    for (const f of frames) {
      expect(f.startsWith('data:{"text":')).toBe(true); // no space after the colon
      text += (JSON.parse(f.slice(5)) as { text: string }).text;
    }
    expect(text.length).toBeGreaterThan(0);

    if (!REAL) {
      expect(text).toContain('<tool args="src/App.tsx">');
      expect(text).toContain('<file path="src/App.tsx">');
      // saga: intelligence -> file-storage-request-event -> workspace stores it -> project file changes
      const stored = await until(async () => {
        const r = await api(`/workspace/projects/${projectId}/files/content?path=src/App.tsx`, { token: users.owner.token });
        const body = await r.text();
        return body.includes('Hello from fake Gemini') ? body : undefined;
      }, 'the generated file to be stored');
      expect(stored).toContain('Hello from fake Gemini');
    }
  });

  it('chat history: USER then ASSISTANT with THOUGHT first, ordered events, tokens recorded; private per user', async () => {
    const history = await until(async () => {
      const h = (await (await api(`/intelligence/chat/projects/${projectId}`, { token: users.owner.token })).json()) as Json[];
      return h.length >= 2 ? h : undefined;
    }, 'chat history');
    expect(history[0]).toMatchObject({ role: 'USER', content: 'Change the App heading to Hello' });
    const assistant = history[1]!;
    expect(assistant.role).toBe('ASSISTANT');
    const events = assistant.events as Json[];
    expect(events[0]).toMatchObject({ type: 'THOUGHT', sequenceOrder: 0 });
    expect(events[0]!.content).toMatch(/^Thought for \d+s$/);
    expect(events.map((e) => e.sequenceOrder)).toEqual([...events.map((e) => e.sequenceOrder)].sort((a, b) => a - b));
    expect(assistant.tokensUsed).toBeGreaterThan(0);
    if (!REAL) {
      expect(events.map((e) => e.type)).toEqual(['THOUGHT', 'TOOL_LOG', 'MESSAGE', 'FILE_EDIT', 'MESSAGE']);
      expect(events.find((e) => e.type === 'FILE_EDIT')).toMatchObject({ filePath: 'src/App.tsx' });
      expect(assistant.content).toBe('I will update src/App.tsx.\n\nDone.');
    }
    const other = (await (await api(`/intelligence/chat/projects/${projectId}`, { token: users.viewer.token })).json()) as Json[];
    expect(other).toEqual([]);
  });

  it('validation: blank message is a 400 ApiError', async () => {
    const res = await stream(users.owner.token, '   ');
    expect(res.status).toBe(400);
    expect(await j(res)).toMatchObject({ status: 'BAD_REQUEST', message: 'Input Validation Failed' });
  });
});

describe('preview-proxy', () => {
  it('routes by Host via the Redis key workspace-service would write, 404 for unknown hosts', async () => {
    const vite = http.createServer((req, res) => res.end(`vite says ${req.url}`));
    await new Promise<void>((r) => vite.listen(0, '127.0.0.1', r));
    const port = (vite.address() as AddressInfo).port;
    const host = `project-${run}.localhost`;
    execSync(`docker compose exec -T redis redis-cli set route:${host} 127.0.0.1:${port} EX 120`, { stdio: 'ignore' });
    try {
      const get = (hostHeader: string) =>
        new Promise<{ status: number; body: string }>((resolve, reject) => {
          http.get({ host: '127.0.0.1', port: Number(process.env['E2E_PREVIEW_PROXY_PORT']), path: '/src/main.tsx', headers: { host: hostHeader } }, (res) => {
            let body = '';
            res.on('data', (c) => (body += c));
            res.on('end', () => resolve({ status: res.statusCode!, body }));
          }).on('error', reject);
        });
      expect(await get(`${host}:8090`)).toEqual({ status: 200, body: 'vite says /src/main.tsx' });
      expect((await get('unknown-project.localhost')).status).toBe(404);
    } finally {
      execSync(`docker compose exec -T redis redis-cli del route:${host}`, { stdio: 'ignore' });
      vite.close();
    }
  });
});
