import { Pin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/cn';
import { usePinned } from '../lib/prefs';
import { timeAgo } from '../lib/time';
import type { ProjectRole, ProjectSummary } from '../lib/types';
import { ProjectMenu } from './ProjectMenu';
import { ProjectThumb } from './ProjectThumb';

export const ROLE_LABEL: Record<ProjectRole, string> = { OWNER: 'Owner', EDITOR: 'Can edit', VIEWER: 'Can view' };

export function RoleBadge({ role, className }: { role: ProjectRole; className?: string }) {
  if (role === 'OWNER') return null;
  return <span className={cn('rounded-full bg-fg/[0.07] px-2 py-0.5 text-[11px] font-medium text-fg-3', className)}>{ROLE_LABEL[role]}</span>;
}

/** Grid card: thumbnail on top, name and "edited" time below, hover actions. */
export function ProjectCard({ project }: { project: ProjectSummary }) {
  const pinned = usePinned().isPinned(project.id);
  return (
    <div className="group relative animate-fade-in">
      <Link to={`/projects/${project.id}`} className="block overflow-hidden rounded-2xl border border-line bg-surface shadow-surface outline-none transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-float focus-visible:ring-2 focus-visible:ring-accent/60">
        <ProjectThumb id={project.id} className="aspect-[16/10]" />
        <div className="flex items-center gap-2 p-3.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-fg-heading">{project.name}</p>
            <p className="mt-0.5 truncate text-xs text-fg-3">Edited {timeAgo(project.updatedAt)}</p>
          </div>
          <RoleBadge role={project.role} />
        </div>
      </Link>
      {pinned && <span className="pointer-events-none absolute left-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-full bg-surface/90 text-fg-2 shadow-surface"><Pin size={12} /></span>}
      <div className="absolute right-2.5 top-2.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [&_button]:bg-surface/90 [&_button]:shadow-surface">
        <ProjectMenu project={project} />
      </div>
    </div>
  );
}

/** Table-style row for the list view of the Projects page. */
export function ProjectRow({ project }: { project: ProjectSummary }) {
  const pinned = usePinned().isPinned(project.id);
  return (
    <div className="group relative flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-fg/[0.04]">
      <Link to={`/projects/${project.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent/60">
        <ProjectThumb id={project.id} className="h-12 w-[76px] shrink-0 rounded-lg" />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-fg-heading">{project.name}{pinned && <Pin size={12} className="shrink-0 text-fg-3" />}</p>
          <p className="truncate text-xs text-fg-3">Edited {timeAgo(project.updatedAt)}</p>
        </div>
      </Link>
      <RoleBadge role={project.role} />
      <ProjectMenu project={project} className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100" />
    </div>
  );
}
