import { Link2, Loader2, MoreHorizontal, UserMinus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Member, ProjectRole } from '../../lib/types';
import { Avatar } from '../ui/avatar';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../ui/dropdown';
import { Input } from '../ui/input';
import { MenuSelect } from '../ui/menu-select';
import { Skeleton } from '../ui/skeleton';
import { projectUrl } from '../ProjectMenu';

type Invitable = Exclude<ProjectRole, 'OWNER'>;
const ROLE_OPTIONS: { value: Invitable; label: string; hint: string }[] = [
  { value: 'EDITOR', label: 'Can edit', hint: 'Chat with the AI and change the project' },
  { value: 'VIEWER', label: 'Can view', hint: 'Read-only access' },
];
const label = (r: ProjectRole): string => (r === 'OWNER' ? 'Owner' : r === 'EDITOR' ? 'Can edit' : 'Can view');

interface Props {
  open: boolean;
  onOpenChange(open: boolean): void;
  projectId: number;
  projectName: string;
  /** only the owner can invite, change roles and remove people */
  canManage: boolean;
}

export function ShareDialog({ open, onOpenChange, projectId, projectName, canManage }: Props) {
  const { session } = useAuth();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Invitable>('EDITOR');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMembers(await api.members(projectId));
    } catch (e) {
      setMembers((m) => m ?? []);
      setError(e instanceof ApiError ? e.message : 'Could not load members');
    }
  }, [projectId]);
  useEffect(() => {
    if (open) {
      setError(null);
      void load();
    }
  }, [open, load]);

  const fail = (e: unknown, fallback: string) => setError(e instanceof ApiError ? e.message : fallback);

  async function invite(e: FormEvent) {
    e.preventDefault();
    const who = email.trim();
    if (!who) return;
    setBusy(true);
    setError(null);
    try {
      await api.invite(projectId, who, role);
      setEmail('');
      toast.success(`Invited ${who}`);
      await load();
    } catch (err) {
      fail(err, 'Could not invite that person');
    } finally {
      setBusy(false);
    }
  }
  async function changeRole(m: Member, next: Invitable) {
    setError(null);
    try {
      await api.updateMemberRole(projectId, m.userId, next);
      await load();
    } catch (err) {
      fail(err, 'Could not change the role');
    }
  }
  async function remove(m: Member) {
    setError(null);
    try {
      await api.removeMember(projectId, m.userId);
      toast.success(`Removed ${m.name ?? m.username ?? 'member'}`);
      await load();
    } catch (err) {
      fail(err, 'Could not remove that person');
    }
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(projectUrl(projectId));
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent width="max-w-lg">
        <DialogTitle>Share “{projectName}”</DialogTitle>
        <DialogDescription>{canManage ? 'Invite people by email. They need an account to open the project.' : 'People with access to this project.'}</DialogDescription>

        {canManage && (
          <form onSubmit={(e) => void invite(e)} className="mt-5 flex items-center gap-2">
            <Input type="email" required aria-label="Email address" placeholder="Invite by email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10 flex-1 rounded-full px-4" />
            <MenuSelect<Invitable> aria-label="Access level" value={role} onChange={setRole} align="end" className="h-10 rounded-full border border-line bg-surface px-3.5" options={ROLE_OPTIONS} />
            <Button type="submit" disabled={busy || !email.trim()}>{busy && <Loader2 size={14} className="animate-spin" />} Invite</Button>
          </form>
        )}
        {error && <p role="alert" className="mt-3 rounded-xl bg-danger/10 px-3.5 py-2.5 text-sm text-danger-fg">{error}</p>}

        <h3 className="mb-1 mt-6 text-xs font-medium text-fg-4">People with access</h3>
        <ul className="-mx-2 max-h-[300px] overflow-y-auto">
          {members === null && [0, 1].map((i) => <li key={i} className="flex items-center gap-3 px-2 py-2.5"><Skeleton className="h-8 w-8 rounded-full" /><Skeleton className="h-4 w-40" /></li>)}
          {members?.map((m) => {
            const name = m.name ?? m.username ?? `User ${m.userId}`;
            const isYou = !!session && m.username?.toLowerCase() === session.username.toLowerCase();
            return (
              <li key={m.userId} className="flex items-center gap-3 rounded-xl px-2 py-2">
                <Avatar name={name} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg-heading">{name}{isYou && <span className="ml-1.5 text-xs font-normal text-fg-4">you</span>}</p>
                  {m.username && m.username !== name && <p className="truncate text-xs text-fg-3">{m.username}</p>}
                </div>
                {canManage && m.projectRole !== 'OWNER' ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm text-fg-2 outline-none transition-colors hover:bg-fg/[0.06] focus-visible:ring-2 focus-visible:ring-accent/50 data-[state=open]:bg-fg/[0.06]" aria-label={`Change access for ${name}`}>
                      {label(m.projectRole)} <MoreHorizontal size={14} className="text-fg-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuRadioGroup value={m.projectRole} onValueChange={(v) => void changeRole(m, v as Invitable)}>
                        {ROLE_OPTIONS.map((o) => <DropdownMenuRadioItem key={o.value} value={o.value}>{o.label}</DropdownMenuRadioItem>)}
                      </DropdownMenuRadioGroup>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive onSelect={() => void remove(m)}><UserMinus size={15} /> Remove access</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <span className="px-2.5 text-sm text-fg-3">{label(m.projectRole)}</span>
                )}
              </li>
            );
          })}
        </ul>

        <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
          <Button variant="outline" size="sm" onClick={() => void copyLink()}><Link2 size={14} /> Copy link</Button>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
