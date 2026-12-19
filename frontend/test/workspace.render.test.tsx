import { cleanup, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspacePage } from '../src/pages/WorkspacePage';
import { mockGateway, ok, renderApp, signals, signIn, sse } from './helpers';

// Monaco needs a real browser (workers, canvas): swap the editor for a plain element in jsdom.
vi.mock('../src/components/CodeEditor', () => ({
  default: ({ path, value }: { path: string; value: string }) => <pre data-testid="editor" data-path={path}>{value}</pre>,
}));

beforeEach(() => { signals.length = 0; signIn(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

const project = { id: 5, name: 'Todo app', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', role: 'OWNER' };
const base = {
  'GET /workspace/projects': ok([project]),
  'GET /workspace/projects/5': ok(project),
  'GET /workspace/projects/5/files': ok({ files: [{ path: 'src/App.tsx' }] }),
  'GET /intelligence/chat/projects/5': ok([]),
};

function mount(state?: unknown) {
  return renderApp(
    <Routes><Route path="/projects/:projectId" element={<WorkspacePage />} /></Routes>,
    [{ pathname: '/projects/5', state }],
  );
}

describe('WorkspacePage renders (no white screen)', () => {
  it('shows the project, chat and the Code / Preview views', async () => {
    mockGateway(base);
    mount();
    expect((await screen.findAllByText('Todo app')).length).toBeGreaterThan(0);
    expect(screen.getByPlaceholderText(/Ask Lovable/)).toBeTruthy();
    expect(screen.getAllByRole('tab', { name: /Code/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('tab', { name: /Preview/ }).length).toBeGreaterThan(0);
    expect(await screen.findByRole('button', { name: 'App.tsx' })).toBeTruthy(); // file tree entry
  });

  it('auto-sends the first prompt from the home page and shows the streamed reply', async () => {
    const calls: string[] = [];
    mockGateway({
      ...base,
      'POST /intelligence/chat/stream': () => { calls.push('stream'); return sse('<message>On **it**</message><file path="src/App.tsx">const a = 1;</file>')(); },
    });
    mount({ prompt: 'make a todo app' });
    await waitFor(() => expect(calls).toEqual(['stream']));
    expect(await screen.findByText('it', { selector: 'strong' })).toBeTruthy(); // markdown is rendered
    // Regression: React StrictMode's mount/unmount/mount used to abort the first prompt's request (ERR_ABORTED, no reply).
    expect(signals.some((s) => s.aborted)).toBe(false);
    expect(screen.getByText('make a todo app')).toBeTruthy();
    expect((await screen.findAllByText('src/App.tsx', { selector: 'span.font-mono' })).length).toBeGreaterThan(0);
  });

  it('view-only members cannot chat', async () => {
    mockGateway({ ...base, 'GET /workspace/projects/5': ok({ ...project, role: 'VIEWER' }) });
    mount();
    const box = await screen.findByPlaceholderText('You have view-only access');
    expect((box as HTMLTextAreaElement).disabled).toBe(true);
  });

  it('explains a missing project instead of a blank page', async () => {
    mockGateway({ ...base, 'GET /workspace/projects/5': () => new Response(JSON.stringify({ status: 'NOT_FOUND', message: 'nope' }), { status: 404 }) });
    mount();
    expect(await screen.findByText(/not found, or you do not have access/i)).toBeTruthy();
  });
});
