import { ExternalLink, Link2, MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { cn } from '../lib/cn';
import { usePinned } from '../lib/prefs';
import type { ProjectSummary } from '../lib/types';
import { useProjectDialogs } from './ProjectDialogs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown';

interface Props {
  project: ProjectSummary;
  /** override the trigger button */
  children?: ReactNode;
  className?: string;
  align?: 'start' | 'center' | 'end';
}

export const projectUrl = (id: number): string => `${window.location.origin}/projects/${id}`;

/** The "⋯" menu shown on cards and in the sidebar. Only offers what the person's role allows. */
export function ProjectMenu({ project, children, className, align = 'end' }: Props) {
  const nav = useNavigate();
  const pinned = usePinned();
  const dialogs = useProjectDialogs();
  const isPinned = pinned.isPinned(project.id);
  const canEdit = project.role !== 'VIEWER';

  async function copy() {
    try {
      await navigator.clipboard.writeText(projectUrl(project.id));
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {children ?? (
          <button
            type="button"
            aria-label={`Actions for ${project.name}`}
            onClick={(e) => e.stopPropagation()}
            className={cn('grid h-7 w-7 place-items-center rounded-lg text-fg-3 outline-none transition-colors hover:bg-fg/[0.08] hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/50 data-[state=open]:bg-fg/[0.08]', className)}
          >
            <MoreHorizontal size={16} />
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-52" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => nav(`/projects/${project.id}`)}>
          <ExternalLink size={15} /> Open
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => window.open(`/projects/${project.id}`, '_blank', 'noopener')}>
          <ExternalLink size={15} /> Open in new tab
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => pinned.toggle(project.id)}>
          {isPinned ? <PinOff size={15} /> : <Pin size={15} />} {isPinned ? 'Unpin' : 'Pin'}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void copy()}>
          <Link2 size={15} /> Copy link
        </DropdownMenuItem>
        {(canEdit || project.role === 'OWNER') && <DropdownMenuSeparator />}
        {canEdit && (
          <DropdownMenuItem onSelect={() => dialogs.rename(project)}>
            <Pencil size={15} /> Rename
          </DropdownMenuItem>
        )}
        {project.role === 'OWNER' && (
          <DropdownMenuItem destructive onSelect={() => dialogs.remove(project)}>
            <Trash2 size={15} /> Delete
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
