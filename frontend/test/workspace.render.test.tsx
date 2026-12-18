// @vitest-environment jsdom
import { StrictMode } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../src/lib/auth';
import { WorkspacePage } from '../src/pages/WorkspacePage';
import { setToken } from '../src/lib/api';

// Monaco needs a real browser (workers, canvas): swap the editor for a plain element in jsdom.
vi.mock('../src/components/CodeEditor', () => ({
  default: ({ path, value }: { path: string; value: string }) => <pre data-testid="editor" data-path={path}>{value}</pre>,
}));

const jwt = `h.${btoa(JSON.stringify({ sub: 'a@b.c', name: 'A', exp: Math.floor(Date.now() / 1000) + 600 }))}.s`;

const signals: AbortSignal[] = [];
function mockGateway(routes: Record<string, () => Response>) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.signal) signals.push(init.signal);
    const key = `${init?.method ?? 'GET'} ${new URL(url).pathname}`;
    const h = routes[key];
    if (!h) return new Response(JSON.stringify({ status: 'NOT_FOUND', message: `no mock for ${key}` }), { status: 404 });
    return h();
  }));
}
const ok = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const stream = (text: string) => () => new Response(`data:${JSON.stringify({ text })}\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } });

beforeEach(() => { localStorage.setItem('lovable.token', jwt); setToken(jwt); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

const project = { id: 5, name: 'Todo app', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', role: 'OWNER' };
const base = {
  'GET /workspace/projects/5': ok(project),
  'GET /workspace/projects/5/files': ok({ files: [{ path: 'src/App.tsx' }] }),
  'GET /intelligence/chat/projects/5': ok([]),
};

function mount(state?: unknown) {
  return render(
    <StrictMode><MemoryRouter initialEntries={[{ pathname: '/projects/5', state }]}>
      <AuthProvider>
        <Routes><Route path="/projects/:projectId" element={<WorkspacePage />} /></Routes>
      </AuthProvider>
    </MemoryRouter></StrictMode>,
  );
}

describe('WorkspacePage renders (no white screen)', () => {
  it('shows the project, chat and tabs', async () => {
    mockGateway(base);
    mount();
    expect(await screen.findByText('Todo app')).toBeTruthy();
    expect(screen.getByPlaceholderText(/Ask Lovable/)).toBeTruthy();
    expect(screen.getByText('code')).toBeTruthy();
  });

  it('auto-sends the first prompt from the home page and shows the streamed reply', async () => {
    const calls: string[] = [];
    mockGateway({
      ...base,
      'POST /intelligence/chat/stream': () => { calls.push('stream'); return stream('<message>On it</message><file path="src/App.tsx">const a = 1;</file>')(); },
    });
    mount({ prompt: 'make a todo app' });
    await waitFor(() => expect(calls).toEqual(['stream']));
    expect(await screen.findByText('On it')).toBeTruthy();
    // Regression: React StrictMode's mount/unmount/mount used to abort the first prompt's request (ERR_ABORTED, no reply).
    expect(signals.some((s) => s.aborted)).toBe(false);
    expect(screen.getByText('make a todo app')).toBeTruthy();
    expect(screen.getByText('src/App.tsx', { selector: 'span.font-mono' })).toBeTruthy();
  });
});
