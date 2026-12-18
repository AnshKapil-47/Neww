import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { projectNameFromPrompt } from '../lib/parse';
import type { ProjectSummary } from '../lib/types';
import { Header } from '../components/Header';

const IDEAS = ['A todo app with categories and dark mode', 'A personal finance dashboard with charts', 'A recipe book with search and favorites', 'A landing page for a coffee shop'];

export function HomePage() {
  const { session } = useAuth();
  const nav = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    api.listProjects().then(setProjects).catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load projects'));
  }, [session]);

  async function start(text: string) {
    const message = text.trim();
    if (!message) return;
    if (!session) {
      nav('/signup', { state: { from: '/' } });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const p = await api.createProject(projectNameFromPrompt(message));
      nav(`/projects/${p.id}`, { state: { prompt: message } });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create the project');
      setBusy(false);
    }
  }

  async function remove(p: ProjectSummary) {
    if (!window.confirm(`Delete "${p.name}"? This cannot be undone.`)) return;
    try {
      await api.deleteProject(p.id);
      setProjects((list) => (list ?? []).filter((x) => x.id !== p.id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not delete the project');
    }
  }

  return (
    <div className="min-h-screen">
      <div className="hero-bg">
        <Header transparent />
        <section className="mx-auto max-w-3xl px-6 pb-28 pt-16 text-center">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Build something <span className="bg-gradient-to-r from-orange-500 via-pink-500 to-indigo-500 bg-clip-text text-transparent">Lovable</span></h1>
          <p className="mt-3 text-lg text-zinc-600">Create apps and websites by chatting with AI.</p>
          <form className="mx-auto mt-8 rounded-3xl border border-zinc-200 bg-white p-3 text-left shadow-glow" onSubmit={(e) => { e.preventDefault(); void start(prompt); }}>
            <textarea
              className="h-24 w-full resize-none bg-transparent p-2 text-base outline-none"
              placeholder="Ask Lovable to create a web app that…"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void start(prompt); } }}
            />
            <div className="flex justify-end"><button className="btn btn-dark" disabled={busy || !prompt.trim()}>{busy ? 'Creating…' : 'Build →'}</button></div>
          </form>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {IDEAS.map((i) => <button key={i} className="rounded-full border border-zinc-200 bg-white/80 px-3 py-1 text-xs text-zinc-600 hover:bg-white" onClick={() => setPrompt(i)}>{i}</button>)}
          </div>
          {error && <p className="mx-auto mt-4 max-w-md rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </section>
      </div>

      {session && (
        <section className="mx-auto max-w-5xl px-6 py-10">
          <h2 className="mb-4 text-xl font-semibold">Your projects</h2>
          {projects === null ? <p className="text-sm text-zinc-500">Loading…</p> : projects.length === 0 ? <p className="text-sm text-zinc-500">Nothing here yet. Describe an app above to create your first project.</p> : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <li key={p.id} className="group relative rounded-2xl border border-zinc-200 p-4 transition hover:shadow-md">
                  <Link to={`/projects/${p.id}`} className="block">
                    <div className="mb-3 h-24 rounded-xl bg-gradient-to-br from-orange-100 via-pink-100 to-indigo-100" />
                    <div className="truncate font-medium">{p.name}</div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5">{p.role}</span>
                      <span>Edited {new Date(p.updatedAt).toLocaleDateString()}</span>
                    </div>
                  </Link>
                  {p.role === 'OWNER' && <button className="absolute right-3 top-3 hidden rounded-lg bg-white/90 px-2 py-1 text-xs text-red-600 shadow group-hover:block" onClick={() => void remove(p)}>Delete</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
