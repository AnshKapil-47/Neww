import { ArrowRight, FolderPlus, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { HeroArt } from '../components/HeroArt';
import { ProjectCard } from '../components/ProjectCard';
import { PromptBox } from '../components/PromptBox';
import { TemplateArt } from '../components/TemplateArt';
import { Button } from '../components/ui/button';
import { Skeleton } from '../components/ui/skeleton';
import { firstName, useAuth } from '../lib/auth';
import { BRAND } from '../lib/brand';
import { cn } from '../lib/cn';
import { takePendingPrompt } from '../lib/pending-prompt';
import { useRecent } from '../lib/prefs';
import { useProjects } from '../lib/projects';
import { useStartProject } from '../lib/start-project';
import { TEMPLATES } from '../lib/templates';
import type { ProjectSummary } from '../lib/types';

type Tab = 'recent' | 'mine' | 'shared' | 'templates';
const TABS: { id: Tab; label: string }[] = [
  { id: 'recent', label: 'Recently viewed' },
  { id: 'mine', label: 'My projects' },
  { id: 'shared', label: 'Shared with me' },
  { id: 'templates', label: 'Templates' },
];

export function DashboardPage() {
  const { session } = useAuth();
  const { projects, error, refresh } = useProjects();
  const { start, busy } = useStartProject();
  const recent = useRecent();
  const [prompt, setPrompt] = useState('');
  const [tab, setTab] = useState<Tab>('recent');
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const focusToken = (useLocation().state as { focus?: number } | null)?.focus;

  // A prompt typed on the landing page before signing up is sent now.
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    const pending = takePendingPrompt();
    if (pending) void startRef.current(pending);
  }, []);
  // "New project" in the sidebar lands here with a token: put the cursor in the prompt box.
  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
    if (focusToken) inputRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focusToken]);

  const visible = useMemo<ProjectSummary[]>(() => {
    const all = projects ?? [];
    const q = query.trim().toLowerCase();
    const rank = new Map(recent.map((r, i) => [r.id, i]));
    let list: ProjectSummary[];
    if (tab === 'mine') list = all.filter((p) => p.role === 'OWNER');
    else if (tab === 'shared') list = all.filter((p) => p.role !== 'OWNER');
    else list = [...all].sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    if (q) list = list.filter((p) => p.name.toLowerCase().includes(q));
    return list.slice(0, tab === 'recent' ? 9 : 60);
  }, [projects, tab, query, recent]);

  const templates = TEMPLATES.filter((t) => !query.trim() || `${t.title} ${t.tag}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8);
  const name = session ? firstName(session) : '';

  return (
    <div className="pb-16">
      <section className="relative isolate m-2 overflow-hidden rounded-[22px] sm:m-3">
        <HeroArt view="hero" />
        <div className="relative px-5 pb-20 pt-16 text-center sm:pb-28 sm:pt-24">
          <h1 className="display animate-slide-up text-[32px] sm:text-[44px]">Ready to build, {name}?</h1>
          <p className="mt-3 animate-slide-up text-base text-fg-2 [animation-delay:60ms]">Describe an app and {BRAND} will start building it.</p>
          <div className="mx-auto mt-8 max-w-[660px] animate-slide-up [animation-delay:120ms]">
            <PromptBox value={prompt} onChange={setPrompt} onSubmit={() => void start(prompt)} busy={busy} inputRef={inputRef} placeholder={`Ask ${BRAND} to create a web app that…`} />
          </div>
        </div>
      </section>

      <section className="mx-auto mt-6 w-full max-w-[1200px] px-5 sm:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label="Project filters" className="flex flex-wrap gap-1">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cn('h-8 rounded-full px-3.5 text-sm transition-colors', tab === t.id ? 'bg-fg/[0.08] font-medium text-fg-heading' : 'text-fg-3 hover:bg-fg/[0.05] hover:text-fg')}>
                {t.label}
              </button>
            ))}
          </div>
          <label className="relative block w-full sm:w-64">
            <span className="sr-only">Search</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-4" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tab === 'templates' ? 'Search templates' : 'Search projects'} className="h-9 w-full rounded-full border border-line bg-surface pl-9 pr-3 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-fg-4 hover:border-line-strong focus:border-accent focus:ring-4 focus:ring-accent/15" />
          </label>
        </div>

        {error && (
          <div role="alert" className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger-fg">
            {error}
            <Button size="sm" variant="outline" onClick={() => void refresh()}>Retry</Button>
          </div>
        )}

        {tab === 'templates' ? (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {templates.map((t) => (
                <button key={t.id} type="button" disabled={busy} onClick={() => void start(t.prompt)} className="group overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-surface outline-none transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-float focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-60">
                  <TemplateArt kind={t.art.kind} from={t.art.from} to={t.art.to} className="aspect-[16/10]" />
                  <div className="p-3.5"><p className="text-xs text-fg-3">{t.tag}</p><p className="truncate text-sm font-medium text-fg-heading">{t.title}</p></div>
                </button>
              ))}
            </div>
            <Link to="/templates" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-fg-heading hover:underline">Browse all templates <ArrowRight size={14} /></Link>
          </>
        ) : projects === null ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i}><Skeleton className="aspect-[16/10] rounded-2xl" /><Skeleton className="mt-3 h-4 w-2/3" /><Skeleton className="mt-2 h-3 w-1/3" /></div>)}</div>
        ) : visible.length === 0 ? (
          <div className="grid place-items-center rounded-2xl border border-dashed border-line-strong px-6 py-16 text-center">
            <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-fg/[0.06] text-fg-3"><FolderPlus size={22} /></span>
            <p className="font-medium text-fg-heading">{query ? 'No projects match your search' : tab === 'shared' ? 'Nothing has been shared with you yet' : 'No projects yet'}</p>
            <p className="mt-1 max-w-sm text-sm text-fg-3">{query ? 'Try a different name.' : tab === 'shared' ? 'Projects other people invite you to will show up here.' : 'Describe an app in the box above to create your first project.'}</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{visible.map((p) => <ProjectCard key={p.id} project={p} />)}</div>
        )}
        {tab !== 'templates' && projects && projects.length > visible.length && !query && (
          <Link to="/projects" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-fg-heading hover:underline">View all projects <ArrowRight size={14} /></Link>
        )}
      </section>
    </div>
  );
}
