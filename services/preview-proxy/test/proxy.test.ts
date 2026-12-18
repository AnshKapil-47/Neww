import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createPreviewServer, hostnameOf, targetUrl } from '../src/proxy.js';

const log = { info: () => {}, warn: () => {}, error: () => {} };
const closers: (() => void)[] = [];
afterEach(() => closers.splice(0).forEach((c) => c()));

const listen = (s: http.Server) =>
  new Promise<number>((r) => s.listen(0, '127.0.0.1', () => { closers.push(() => s.close()); r((s.address() as AddressInfo).port); }));

async function setup(routes: Record<string, string>, extra: Partial<Parameters<typeof createPreviewServer>[0]> = {}) {
  const calls: string[] = [];
  const server = createPreviewServer({
    lookup: async (h) => { calls.push(h); return routes[h] ?? null; },
    log,
    retryDelayMs: 20,
    maxRetries: 3,
    ...extra,
  });
  return { port: await listen(server), calls, server };
}
const get = (port: number, host: string, path = '/') =>
  new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path, headers: { host } }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body }));
    }).on('error', reject);
  });

describe('helpers', () => {
  it('hostnameOf strips the port; targetUrl keeps ip:port and defaults bare hosts to 5173', () => {
    expect(hostnameOf('project-1.localhost:8090')).toBe('project-1.localhost');
    expect(hostnameOf(undefined)).toBe('');
    expect(targetUrl('10.1.2.3:5173')).toBe('http://10.1.2.3:5173');
    expect(targetUrl('localhost:5173')).toBe('http://localhost:5173');
    expect(targetUrl('preview-svc')).toBe('http://preview-svc:5173');
  });
});

describe('preview proxy', () => {
  it('proxies by Host header to the stored target, forwarding path and X-Forwarded-*', async () => {
    const seen: http.IncomingHttpHeaders[] = [];
    const vite = http.createServer((req, res) => { seen.push(req.headers); res.end(`vite:${req.url}`); });
    const vitePort = await listen(vite);
    const { port, calls } = await setup({ 'project-1.localhost': `127.0.0.1:${vitePort}` });
    const res = await get(port, 'project-1.localhost:8090', '/src/main.tsx?t=1');
    expect(res).toMatchObject({ status: 200, body: 'vite:/src/main.tsx?t=1' });
    expect(calls).toEqual(['project-1.localhost']);
    expect(seen[0]!['x-forwarded-for']).toBeTruthy();
    expect(seen[0]!['x-forwarded-host']).toBe('project-1.localhost:8090');
    expect(seen[0]!.host).toBe(`127.0.0.1:${vitePort}`); // changeOrigin
  });

  it('unknown preview => 404 text/plain with the original message', async () => {
    const { port } = await setup({});
    const res = await get(port, 'nobody.localhost:8090');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toBe('text/plain');
    expect(res.body).toBe('Preview not found or spinning up for nobody.localhost.');
  });

  it('lookup failure (Redis down) is treated as unknown, not a crash', async () => {
    const server = createPreviewServer({ lookup: async () => { throw new Error('redis down'); }, log });
    const port = await listen(server);
    expect((await get(port, 'x.localhost')).status).toBe(404);
  });

  it('retries while Vite is booting: first attempts refused, then it comes up', async () => {
    const free = http.createServer();
    const vitePort = await listen(free);
    await new Promise((r) => free.close(r)); // port is now closed => ECONNREFUSED
    const { port } = await setup({ 'p.localhost': `127.0.0.1:${vitePort}` }, { maxRetries: 10, retryDelayMs: 50 });
    const pending = get(port, 'p.localhost');
    await new Promise((r) => setTimeout(r, 120));
    const vite = http.createServer((_q, s) => s.end('finally up'));
    await new Promise<void>((r) => vite.listen(vitePort, '127.0.0.1', r));
    closers.push(() => vite.close());
    expect(await pending).toMatchObject({ status: 200, body: 'finally up' });
  });

  it('all retries exhausted => 502 "Preview Starting Up..." page that auto-reloads', async () => {
    const free = http.createServer();
    const vitePort = await listen(free);
    await new Promise((r) => free.close(r));
    const { port } = await setup({ 'p.localhost': `127.0.0.1:${vitePort}` });
    const res = await get(port, 'p.localhost');
    expect(res.status).toBe(502);
    expect(res.headers['content-type']).toBe('text/html');
    expect(res.body).toContain('<h2>Preview Starting Up...</h2>');
    expect(res.body).toContain('location.reload()');
  });

  it('/__health answers without touching Redis', async () => {
    const { port, calls } = await setup({});
    expect((await get(port, 'anything', '/__health')).body).toBe('{"status":"UP"}');
    expect(calls).toEqual([]);
  });

  it('proxies WebSocket upgrades (Vite HMR) and destroys the socket for unknown hosts', async () => {
    const upstream = http.createServer();
    upstream.on('upgrade', (_req, socket) => {
      socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\nhello-ws');
    });
    const upPort = await listen(upstream);
    const { port } = await setup({ 'p.localhost': `127.0.0.1:${upPort}` });

    const open = (host: string) =>
      new Promise<string>((resolve) => {
        const s = net.connect(port, '127.0.0.1', () =>
          s.write(`GET /?token=1 HTTP/1.1\r\nHost: ${host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: x\r\nSec-WebSocket-Version: 13\r\n\r\n`));
        let data = '';
        s.on('data', (c) => (data += c));
        s.on('close', () => resolve(data));
        s.on('error', () => resolve(data));
        setTimeout(() => s.destroy(), 400);
      });
    expect(await open('p.localhost')).toContain('101 Switching Protocols');
    expect(await open('unknown.localhost')).toBe('');
  });
});
