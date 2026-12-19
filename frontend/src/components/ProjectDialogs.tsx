import { Loader2 } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ApiError } from '../lib/api';
import { useProjects } from '../lib/projects';
import type { ProjectSummary } from '../lib/types';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';

interface Api {
  rename(p: Pick<ProjectSummary, 'id' | 'name'>): void;
  remove(p: Pick<ProjectSummary, 'id' | 'name'>, onDone?: () => void): void;
}
const Ctx = createContext<Api | null>(null);
export const useProjectDialogs = (): Api => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useProjectDialogs outside ProjectDialogsProvider');
  return v;
};

type Target = Pick<ProjectSummary, 'id' | 'name'>;

/** Rename and delete dialogs, mounted once so any menu in the app can open them. */
export function ProjectDialogsProvider({ children }: { children: ReactNode }) {
  const { rename, remove } = useProjects();
  const [renaming, setRenaming] = useState<Target | null>(null);
  const [deleting, setDeleting] = useState<{ project: Target; onDone?: () => void } | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const openRename = useCallback((p: Target) => {
    setName(p.name);
    setRenaming(p);
  }, []);
  const openDelete = useCallback((p: Target, onDone?: () => void) => setDeleting({ project: p, ...(onDone ? { onDone } : {}) }), []);
  const api = useMemo<Api>(() => ({ rename: openRename, remove: openDelete }), [openRename, openDelete]);

  async function submitRename(e: FormEvent) {
    e.preventDefault();
    const next = name.trim();
    if (!renaming || !next || next === renaming.name) return setRenaming(null);
    setBusy(true);
    try {
      await rename(renaming.id, next);
      toast.success('Project renamed');
      setRenaming(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not rename the project');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await remove(deleting.project.id);
      toast.success(`Deleted “${deleting.project.name}”`);
      deleting.onDone?.();
      setDeleting(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not delete the project');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Ctx.Provider value={api}>
      {children}
      <Dialog open={renaming !== null} onOpenChange={(o) => !o && !busy && setRenaming(null)}>
        <DialogContent>
          <form onSubmit={(e) => void submitRename(e)}>
            <DialogTitle>Rename project</DialogTitle>
            <DialogDescription>This only changes the display name.</DialogDescription>
            <Input autoFocus aria-label="Project name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.currentTarget.select()} className="mt-4" />
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setRenaming(null)} disabled={busy}>Cancel</Button>
              <Button type="submit" disabled={busy || !name.trim()}>{busy && <Loader2 size={15} className="animate-spin" />} Save</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(o) => !o && !busy && setDeleting(null)}>
        <DialogContent>
          <DialogTitle>Delete this project?</DialogTitle>
          <DialogDescription>
            “{deleting?.project.name}” will be removed for you and everyone you shared it with. This can’t be undone from the app.
          </DialogDescription>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)} disabled={busy}>Cancel</Button>
            <Button variant="danger" onClick={() => void confirmDelete()} disabled={busy}>{busy && <Loader2 size={15} className="animate-spin" />} Delete project</Button>
          </div>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}
