import { ChevronsUpDown, FolderKanban, Home, LayoutTemplate, PanelLeft, Pin, Plus, Search, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { cn } from '../../lib/cn';
import { modKey } from '../../lib/platform';
import { usePinned, useRecent } from '../../lib/prefs';
import { useProjects } from '../../lib/projects';
import type { ProjectSummary } from '../../lib/types';
import { useCommandPalette } from '../CommandPalette';
import { ProjectMenu } from '../ProjectMenu';
import { UserMenu } from '../UserMenu';
import { Avatar } from '../ui/avatar';
import { Button } from '../ui/button';
import { Logo } from '../ui/logo';
import { Skeleton } from '../ui/skeleton';
import { Tip } from '../ui/tooltip';

const row = 'group relative flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-sm text-fg-2 outline-none transition-colors hover:bg-fg/[0.06] hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/50';
const active = 'bg-fg/[0.07] font-medium text-fg-heading';

interface NavProps {
  icon: LucideIcon;
  label: string;
  collapsed: boolean;
  to?: string;
  onClick?: () => void;
  end?: boolean;
  hint?: string;
}
function NavItem({ icon: Icon, label, collapsed, to, onClick, end, hint }: NavProps) {
  const body = (
    <>
      <Icon size={17} className="shrink-0" />
      {!collapsed && <span className="flex-1 truncate text-left">{label}</span>}
      {!collapsed && hint && <span className="text-xs text-fg-4">{hint}</span>}
    </>
  );
  const el = to ? (
    <NavLink to={to} end={end} onClick={onClick} className={({ isActive }) => cn(row, collapsed && 'justify-center px-0', isActive && active)} aria-label={collapsed ? label : undefined}>
      {body}
    </NavLink>
  ) : (
    <button type="button" onClick={onClick} className={cn(row, collapsed && 'justify-center px-0')} aria-label={collapsed ? label : undefined}>
      {body}
    </button>
  );
  return collapsed ? <Tip label={label} side="right">{el}</Tip> : el;
}

function ProjectItem({ project, onNavigate }: { project: ProjectSummary; onNavigate?: (() => void) | undefined }) {
  const pinned = usePinned().isPinned(project.id);
  return (
    <div className="group/item relative">
      <NavLink to={`/projects/${project.id}`} onClick={onNavigate} className={({ isActive }) => cn(row, 'pr-8', isActive && active)}>
        {pinned ? <Pin size={13} className="shrink-0 text-fg-4" /> : <span className="grid h-[17px] w-[17px] shrink-0 place-items-center"><span className="h-1.5 w-1.5 rounded-full bg-fg-4/70" /></span>}
        <span className="truncate">{project.name}</span>
      </NavLink>
      <div className="absolute right-1 top-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover/item:opacity-100">
        <ProjectMenu project={project} align="start" />
      </div>
    </div>
  );
}

function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-1 flex items-center justify-between px-2 pt-4 text-xs font-medium text-fg-4">
      {children}
      {action}
    </div>
  );
}

interface Props {
  collapsed: boolean;
  onToggle?: (() => void) | undefined;
  /** closes the mobile drawer after a navigation */
  onNavigate?: (() => void) | undefined;
}

export function Sidebar({ collapsed, onToggle, onNavigate }: Props) {
  const { session } = useAuth();
  const { projects } = useProjects();
  const pinned = usePinned();
  const recent = useRecent();
  const palette = useCommandPalette();
  const nav = useNavigate();

  const all = projects ?? [];
  const rank = new Map(recent.map((r, i) => [r.id, i]));
  const byRecent = [...all].sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  const pinnedProjects = pinned.ids.map((id) => all.find((p) => p.id === id)).filter((p): p is ProjectSummary => !!p);
  const recents = byRecent.filter((p) => !pinned.isPinned(p.id)).slice(0, 6);
  const display = session?.name ?? session?.username ?? '';

  return (
    <aside aria-label="Sidebar" className={cn('flex h-full shrink-0 flex-col bg-depth transition-[width] duration-200 ease-out', collapsed ? 'w-14' : 'w-[260px]')}>
      <div className={cn('flex h-14 items-center px-3', collapsed ? 'justify-center' : 'justify-between')}>
        {collapsed ? (
          onToggle && <Tip label="Expand sidebar" side="right" shortcut={`${modKey} B`}><Button variant="ghost" size="icon" aria-label="Expand sidebar" onClick={onToggle}><PanelLeft size={17} /></Button></Tip>
        ) : (
          <>
            <Logo to="/dashboard" size={22} className="px-1" />
            {onToggle && <Tip label="Collapse sidebar" shortcut={`${modKey} B`}><Button variant="ghost" size="icon" aria-label="Collapse sidebar" onClick={onToggle}><PanelLeft size={17} /></Button></Tip>}
          </>
        )}
      </div>

      <nav aria-label="Primary" className="space-y-0.5 px-2">
        <NavItem icon={Plus} label="New project" collapsed={collapsed} onClick={() => { onNavigate?.(); nav('/dashboard', { state: { focus: Date.now() } }); }} />
        <NavItem icon={Search} label="Search" collapsed={collapsed} hint={`${modKey} K`} onClick={() => { onNavigate?.(); palette.open(); }} />
        <NavItem icon={Home} label="Home" collapsed={collapsed} to="/dashboard" end onClick={onNavigate} />
        <NavItem icon={FolderKanban} label="Projects" collapsed={collapsed} to="/projects" onClick={onNavigate} />
        <NavItem icon={LayoutTemplate} label="Templates" collapsed={collapsed} to="/templates" onClick={onNavigate} />
      </nav>

      <div className={cn('min-h-0 flex-1 overflow-y-auto px-2 pb-2', collapsed && 'hidden')}>
        {pinnedProjects.length > 0 && (
          <>
            <SectionTitle>Pinned</SectionTitle>
            <div className="space-y-0.5">{pinnedProjects.map((p) => <ProjectItem key={p.id} project={p} onNavigate={onNavigate} />)}</div>
          </>
        )}
        <SectionTitle action={all.length > 6 ? <Link to="/projects" onClick={onNavigate} className="rounded px-1 text-xs font-normal text-fg-4 hover:text-fg">View all</Link> : undefined}>Recent projects</SectionTitle>
        {projects === null ? (
          <div className="space-y-1.5 px-1 pt-1">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-6" />)}</div>
        ) : recents.length === 0 && pinnedProjects.length === 0 ? (
          <p className="px-2 py-1 text-[13px] text-fg-4">No projects yet</p>
        ) : (
          <div className="space-y-0.5">{recents.map((p) => <ProjectItem key={p.id} project={p} onNavigate={onNavigate} />)}</div>
        )}
      </div>
      {collapsed && <div className="flex-1" />}

      <div className="p-2">
        <UserMenu
          side={collapsed ? 'right' : 'top'}
          trigger={
            <button type="button" aria-label="Account menu" className={cn('flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left outline-none transition-colors hover:bg-fg/[0.06] focus-visible:ring-2 focus-visible:ring-accent/50 data-[state=open]:bg-fg/[0.06]', collapsed && 'justify-center')}>
              <Avatar name={display} size={30} />
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg-heading">{display}</span>
                    <span className="block truncate text-xs text-fg-3">{session?.username}</span>
                  </span>
                  <ChevronsUpDown size={15} className="shrink-0 text-fg-4" />
                </>
              )}
            </button>
          }
        />
      </div>
    </aside>
  );
}
