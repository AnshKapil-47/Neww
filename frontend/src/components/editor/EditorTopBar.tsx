import { ChevronDown, Code2, FolderKanban, Home, Link2, Loader2, Monitor, Pencil, Pin, PinOff, Play, Trash2, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { cn } from '../../lib/cn';
import { usePinned } from '../../lib/prefs';
import type { ProjectSummary } from '../../lib/types';
import { useProjectDialogs } from '../ProjectDialogs';
import { projectUrl } from '../ProjectMenu';
import { RoleBadge } from '../ProjectCard';
import { UserMenu } from '../UserMenu';
import { Button } from '../ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../ui/dropdown';
import { HeartMark } from '../ui/logo';
import { Tip } from '../ui/tooltip';

export type EditorView = 'code' | 'preview';

interface Props {
  project: ProjectSummary;
  view: EditorView;
  onView(v: EditorView): void;
  generating: boolean;
  previewStarting: boolean;
  onShare(): void;
  onRunPreview(): void;
}

export function EditorTopBar({ project, view, onView, generating, previewStarting, onShare, onRunPreview }: Props) {
  const nav = useNavigate();
  const pinned = usePinned();
  const dialogs = useProjectDialogs();
  const canEdit = project.role !== 'VIEWER';
  const isPinned = pinned.isPinned(project.id);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(projectUrl(project.id));
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  }

  return (
    <header className="relative flex h-12 shrink-0 items-center gap-1.5 border-b border-line bg-canvas px-2.5">
      <UserMenu
        side="bottom"
        trigger={
          <button type="button" aria-label="Main menu" className="flex h-9 items-center gap-1 rounded-lg px-2 outline-none transition-colors hover:bg-fg/[0.06] focus-visible:ring-2 focus-visible:ring-accent/50 data-[state=open]:bg-fg/[0.06]">
            <HeartMark size={22} />
            <ChevronDown size={14} className="text-fg-4" />
          </button>
        }
        extra={
          <>
            <DropdownMenuItem onSelect={() => nav('/dashboard')}><Home size={15} /> Go to dashboard</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => nav('/projects')}><FolderKanban size={15} /> All projects</DropdownMenuItem>
          </>
        }
      />

      <DropdownMenu>
        <DropdownMenuTrigger className="flex h-9 min-w-0 max-w-[40vw] items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-fg-heading outline-none transition-colors hover:bg-fg/[0.06] focus-visible:ring-2 focus-visible:ring-accent/50 data-[state=open]:bg-fg/[0.06] sm:max-w-[280px]">
          <span className="truncate">{project.name}</span>
          <RoleBadge role={project.role} className="hidden sm:inline" />
          <ChevronDown size={14} className="shrink-0 text-fg-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-52">
          {canEdit && <DropdownMenuItem onSelect={() => dialogs.rename(project)}><Pencil size={15} /> Rename</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => pinned.toggle(project.id)}>{isPinned ? <PinOff size={15} /> : <Pin size={15} />} {isPinned ? 'Unpin' : 'Pin'}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void copyLink()}><Link2 size={15} /> Copy link</DropdownMenuItem>
          {project.role === 'OWNER' && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={() => dialogs.remove(project, () => nav('/dashboard'))}><Trash2 size={15} /> Delete</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {generating && (
        <span className="hidden items-center gap-1.5 rounded-full bg-fg/[0.06] px-2.5 py-1 text-xs font-medium text-fg-2 lg:flex"><Loader2 size={12} className="animate-spin" /> Building…</span>
      )}

      <div className="absolute left-1/2 hidden -translate-x-1/2 md:block">
        <div role="tablist" aria-label="View" className="flex rounded-full bg-fg/[0.06] p-0.5">
          {([['code', 'Code', Code2], ['preview', 'Preview', Monitor]] as const).map(([id, text, Icon]) => (
            <button key={id} role="tab" aria-selected={view === id} onClick={() => onView(id)} className={cn('flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/50', view === id ? 'bg-surface font-medium text-fg-heading shadow-surface' : 'text-fg-3 hover:text-fg')}>
              <Icon size={15} /> {text}
            </button>
          ))}
        </div>
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <Tip label="Invite people"><Button variant="outline" size="sm" onClick={onShare}><Users size={14} /> <span className="hidden sm:inline">Share</span></Button></Tip>
        {canEdit && (
          <Button size="sm" onClick={onRunPreview} disabled={previewStarting} className="hidden sm:inline-flex">
            {previewStarting ? <Loader2 size={13} className="animate-spin" /> : <Play size={12} fill="currentColor" />} Run preview
          </Button>
        )}
      </div>
    </header>
  );
}
