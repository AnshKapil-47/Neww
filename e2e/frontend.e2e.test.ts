// Runs the REAL frontend client code (frontend/src/lib) against the live stack through the gateway.
import { describe, expect, it } from 'vitest';
import { api, setToken } from '../frontend/src/lib/api';
import { parseStream, segmentsFromEvents } from '../frontend/src/lib/parse';
import { streamChat } from '../frontend/src/lib/stream';

const G = process.env['E2E_GATEWAY'] ?? 'http://localhost:8080';
const REAL = process.env['E2E_GEMINI_MODE'] === 'real';

describe('frontend client against the gateway', () => {
  it('signup -> create project -> stream (parsed live) -> history segments; the file shows up', async () => {
    const email = `fe-${Date.now()}@e2e.example.com`;
    setToken((await api.signup(email, 'Frontend User', 'password123')).token);
    const project = await api.createProject('Frontend e2e');
    expect((await api.listProjects()).some((p) => p.id === project.id)).toBe(true);
    expect((await api.files(project.id)).map((f) => f.path)).toContain('src/App.tsx');

    let acc = '';
    const chunks: string[] = [];
    await streamChat(project.id, 'Say hello', (t) => { chunks.push(t); acc += t; });
    expect(chunks.length).toBeGreaterThan(0);
    const live = parseStream(acc);
    expect(live.length).toBeGreaterThan(0);
    expect(live.every((s) => s.done)).toBe(true);
    if (!REAL) expect(live.map((s) => s.kind)).toEqual(['tool', 'message', 'file', 'message']);

    await new Promise((r) => setTimeout(r, 1500));
    const history = await api.chatHistory(project.id);
    expect(history.map((m) => m.role)).toEqual(['USER', 'ASSISTANT']);
    const saved = segmentsFromEvents(history[1]!.events);
    expect(saved[0]!.kind).toBe('thought');
    if (!REAL) {
      expect(saved.map((s) => s.kind)).toEqual(['thought', 'tool', 'message', 'file', 'message']);
      expect(await api.fileContent(project.id, 'src/App.tsx')).toContain('Hello from fake Gemini');
    }
  });

  it('errors surface as ApiError with the server message (wrong password, no access)', async () => {
    setToken(null);
    await expect(api.login('nobody@e2e.example.com', 'x')).rejects.toMatchObject({ status: expect.any(Number) });
    await expect(api.listProjects()).rejects.toMatchObject({ status: 401 });
  });

  it('CORS: preflight + real response for the frontend dev and preview origins, none for others', async () => {
    for (const origin of ['http://localhost:5173', 'http://localhost:4173', 'http://127.0.0.1:5173']) {
      const pre = await fetch(`${G}/intelligence/chat/stream`, {
        method: 'OPTIONS',
        headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' },
      });
      expect(pre.status).toBeLessThan(300);
      expect(pre.headers.get('access-control-allow-origin')).toBe(origin);
      expect(pre.headers.get('access-control-allow-credentials')).toBe('true');
      expect(pre.headers.get('access-control-allow-headers')).toBe('authorization,content-type');
    }
    const other = await fetch(`${G}/account/auth/login`, { method: 'OPTIONS', headers: { origin: 'http://evil.example', 'access-control-request-method': 'POST' } });
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
  });
});
