import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setToken } from '../src/lib/api';
import { AuthPage } from '../src/pages/AuthPage';
import { DashboardPage } from '../src/pages/DashboardPage';
import { LandingPage } from '../src/pages/LandingPage';
import { ProjectsPage } from '../src/pages/ProjectsPage';
import { TemplatesPage } from '../src/pages/TemplatesPage';
import { AppShell } from '../src/components/layout/AppShell';
import { mockGateway, ok, renderApp, signIn } from './helpers';

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); setToken(null); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const projects = [
  { id: 1, name: 'Habit tracker', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-06-01T00:00:00Z', role: 'OWNER' },
  { id: 2, name: 'Team wiki', createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-06-02T00:00:00Z', role: 'EDITOR' },
];

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

describe('landing page', () => {
  it('shows the hero and, for a visitor, keeps the prompt through sign-up', async () => {
    mockGateway({});
    renderApp(<><Routes><Route path="/" element={<LandingPage />} /><Route path="/signup" element={<p>sign-up page</p>} /></Routes><Where /></>);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Build something Lovable');
    const box = screen.getByLabelText('Describe what you want to build', { selector: 'textarea' });
    fireEvent.change(box, { target: { value: 'a recipe app' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/signup'));
    expect(sessionStorage.getItem('lovable.pendingPrompt')).toBe('a recipe app');
  });
});

describe('auth page', () => {
  it('signs up and goes to the dashboard', async () => {
    const token = `h.${btoa(JSON.stringify({ sub: 'n@x.io', name: 'New', exp: Math.floor(Date.now() / 1000) + 600 }))}.s`;
    mockGateway({ 'POST /account/auth/signup': ok({ token, user: { id: 1, username: 'n@x.io', name: 'New' } }) });
    renderApp(<><Routes><Route path="/signup" element={<AuthPage mode="signup" />} /><Route path="/dashboard" element={<p>dashboard page</p>} /></Routes></>, ['/signup']);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'New' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'n@x.io' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('dashboard page')).toBeTruthy();
  });
  it('shows a readable error for wrong credentials', async () => {
    mockGateway({ 'POST /account/auth/login': () => new Response(JSON.stringify({ status: 'UNAUTHORIZED', message: 'bad' }), { status: 401 }) });
    renderApp(<Routes><Route path="/login" element={<AuthPage mode="login" />} /></Routes>, ['/login']);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'n@x.io' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Wrong email or password');
  });
});

describe('signed-in app', () => {
  const routes = { 'GET /workspace/projects': ok(projects) };

  it('dashboard greets the user and lists projects, with the sidebar', async () => {
    signIn();
    mockGateway(routes);
    renderApp(<Routes><Route element={<AppShell />}><Route path="/dashboard" element={<DashboardPage />} /></Route></Routes>, ['/dashboard']);
    expect(await screen.findByText('Ready to build, Ada?')).toBeTruthy();
    expect((await screen.findAllByText('Habit tracker')).length).toBeGreaterThan(0); // card + sidebar
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Shared with me' }));
    expect((await screen.findAllByText('Team wiki')).length).toBeGreaterThan(0);
  });

  it('a prompt typed before sign-up is sent after it', async () => {
    signIn();
    sessionStorage.setItem('lovable.pendingPrompt', 'build me a wiki');
    let created = '';
    mockGateway({
      ...routes,
      'POST /workspace/projects': () => { created = 'yes'; return new Response(JSON.stringify({ id: 9, name: 'build me a wiki', createdAt: 'x', updatedAt: 'x' }), { status: 201, headers: { 'content-type': 'application/json' } }); },
    });
    renderApp(<><Routes><Route path="/dashboard" element={<DashboardPage />} /><Route path="/projects/:id" element={<p>editor</p>} /></Routes></>, ['/dashboard']);
    expect(await screen.findByText('editor')).toBeTruthy();
    expect(created).toBe('yes');
    expect(sessionStorage.getItem('lovable.pendingPrompt')).toBeNull();
  });

  it('projects page filters and searches', async () => {
    signIn();
    mockGateway(routes);
    renderApp(<Routes><Route path="/projects" element={<ProjectsPage />} /></Routes>, ['/projects']);
    expect(await screen.findByText('Habit tracker')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Search projects'), { target: { value: 'wiki' } });
    expect(screen.queryByText('Habit tracker')).toBeNull();
    expect(screen.getByText('Team wiki')).toBeTruthy();
  });
});

describe('templates', () => {
  it('lists templates, filters by category and previews the prompt', () => {
    mockGateway({});
    renderApp(<Routes><Route path="/templates" element={<TemplatesPage />} /></Routes>, ['/templates']);
    expect(screen.getByText('Little Fern Café')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Dashboards' }));
    expect(screen.queryByText('Little Fern Café')).toBeNull();
    expect(screen.getByText('Finance dashboard')).toBeTruthy();
    fireEvent.click(screen.getByText('Finance dashboard'));
    expect(screen.getByText(/The first message Lovable will receive/)).toBeTruthy();
  });
});
