import { StrictMode, type ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, type MemoryRouterProps } from 'react-router-dom';
import { vi } from 'vitest';
import { setToken } from '../src/lib/api';
import { AppProviders } from '../src/providers';

/** A JWT the client accepts (the server verifies it in real life; the client only reads the claims). */
export const jwt = `h.${btoa(JSON.stringify({ sub: 'a@b.c', name: 'Ada Lovelace', exp: Math.floor(Date.now() / 1000) + 600 }))}.s`;
export const signIn = (): void => {
  localStorage.setItem('lovable.token', jwt);
  setToken(jwt);
};

export const signals: AbortSignal[] = [];
export type Routes = Record<string, () => Response>;

/** Replaces fetch with a tiny fake gateway keyed by "METHOD /path". Unknown routes answer 404 JSON. */
export function mockGateway(routes: Routes): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal);
      const key = `${init?.method ?? 'GET'} ${new URL(url).pathname}`;
      const h = routes[key];
      if (!h) return new Response(JSON.stringify({ status: 'NOT_FOUND', message: `no mock for ${key}` }), { status: 404 });
      return h();
    }),
  );
}
export const ok = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
export const sse = (text: string) => () => new Response(`data:${JSON.stringify({ text })}\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } });

export function renderApp(ui: ReactNode, entries: MemoryRouterProps['initialEntries'] = ['/']) {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={entries}>
        <AppProviders>{ui}</AppProviders>
      </MemoryRouter>
    </StrictMode>,
  );
}
