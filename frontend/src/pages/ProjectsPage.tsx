import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProjectCard, ProjectRow } from '../components/ProjectCard';
import { Button, buttonVariants } from '../components/ui/button';
import { MenuSelect } from '../components/ui/menu-select';
import { Skeleton } from '../components/ui/skeleton';
import { cn } from '../lib/cn';
import { loadFlag, saveFlag, usePinned } from '../lib/prefs';
import { useProjects } from '../lib/projects';

type Filter = 'all' | 'owned' | 'shared' | 'pinned';
type Sort = 'edited' | 'created' | 'name';

export function ProjectsPage() {
  const { projects, error, refresh } = useProjects();
  const pinned = usePinned();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('edited');
  const [list, setList] = useState(() => loadFlag('projects.list', false));

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = (projects ?? []).filter((p) => (filter === 'owned' ? p.role === 'OWNER' : filter === 'shared' ? p.role !== 'OWNER' : filter === 'pinned' ? pinned.isPinned(p.id) : true));
    if (q) out = out.filter((p) => p.name.toLowerCase().includes(q));
    const cmp: Record<Sort, (a: (typeof out)[number], b: (typeof out)[number]) => number> = {
      edited: (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      created: (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return out.sort(cmp[sort]);
  }, [projects, query, filter, sort, pinned.ids]);

  const setView = (isList: boolean) => {
    setList(isList);
    saveFlag('projects.list', isList);
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-5 py-8 sm:px-8 sm:py-10">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-fg-heading" style={{ letterSpacing: '-0.03em' }}>Projects</h1>
        <Link to="/dashboard" state={{ focus: Date.now() }} className={buttonVariants({ size: 'sm' })}><Plus size={15} /> New project</Link>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <label className="relative block min-w-[200px] flex-1 sm:max-w-xs">
          <span className="sr-only">Search projects</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-4" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search projects" className="h-9 w-full rounded-full border border-line bg-surface pl-9 pr-3 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-fg-4 hover:border-line-strong focus:border-accent focus:ring-4 focus:ring-accent/15" />
        </label>
        <MenuSelect<Filter> aria-label="Filter projects" value={filter} onChange={setFilter} className="h-9 rounded-full border border-line bg-surface px-3.5" options={[{ value: 'all', label: 'All projects' }, { value: 'owned', label: 'Owned by me' }, { value: 'shared', label: 'Shared with me' }, { value: 'pinned', label: 'Pinned' }]} />
        <MenuSelect<Sort> aria-label="Sort projects" value={sort} onChange={setSort} className="h-9 rounded-full border border-line bg-surface px-3.5" options={[{ value: 'edited', label: 'Last edited' }, { value: 'created', label: 'Newest' }, { value: 'name', label: 'Name' }]} />
        <div className="ml-auto flex rounded-full border border-line bg-surface p-0.5" role="group" aria-label="View">
          {([[false, LayoutGrid, 'Grid view'], [true, List, 'List view']] as const).map(([isList, Icon, label]) => (
            <Button key={label} size="icon" variant="ghost" aria-label={label} aria-pressed={list === isList} onClick={() => setView(isList)} className={cn('h-7 w-8', list === isList && 'bg-fg/[0.08] text-fg')}><Icon size={15} /></Button>
          ))}
        </div>
      </div>

      {error && <div role="alert" className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger-fg">{error}<Button size="sm" variant="outline" onClick={() => void refresh()}>Retry</Button></div>}

      {projects === null ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i}><Skeleton className="aspect-[16/10] rounded-2xl" /><Skeleton className="mt-3 h-4 w-2/3" /></div>)}</div>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong px-6 py-16 text-center">
          <p className="font-medium text-fg-heading">{projects.length === 0 ? 'You have no projects yet' : 'No projects match'}</p>
          <p className="mt-1 text-sm text-fg-3">{projects.length === 0 ? 'Start one from the dashboard.' : 'Try a different search or filter.'}</p>
        </div>
      ) : list ? (
        <div className="divide-y divide-line rounded-2xl border border-line bg-surface p-1">{shown.map((p) => <ProjectRow key={p.id} project={p} />)}</div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{shown.map((p) => <ProjectCard key={p.id} project={p} />)}</div>
      )}
    </div>
  );
}
