import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from './api';
import { useAuth } from './auth';
import { forgetViewed, usePinned } from './prefs';
import type { Project, ProjectSummary } from './types';

interface ProjectsState {
  /** null while the first load is running */
  projects: ProjectSummary[] | null;
  error: string | null;
  refresh(): Promise<void>;
  create(name: string): Promise<Project>;
  rename(id: number, name: string): Promise<void>;
  remove(id: number): Promise<void>;
}
const Ctx = createContext<ProjectsState | null>(null);

const byUpdated = (a: ProjectSummary, b: ProjectSummary): number => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();

/** One shared copy of the project list: the sidebar, dashboard, command palette and project pages all read it. */
export function ProjectsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const pinned = usePinned();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const token = session?.token ?? null;

  const refresh = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setProjects([...list].sort(byUpdated));
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load your projects');
      setProjects((cur) => cur ?? []);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setProjects(null);
      setError(null);
      return;
    }
    void refresh();
  }, [token, refresh]);

  const create = useCallback(async (name: string) => {
    const p = await api.createProject(name);
    setProjects((cur) => [{ ...p, role: 'OWNER' as const }, ...(cur ?? []).filter((x) => x.id !== p.id)]);
    return p;
  }, []);

  const rename = useCallback(async (id: number, name: string) => {
    const updated = await api.renameProject(id, name);
    setProjects((cur) => (cur ? cur.map((p) => (p.id === id ? { ...p, name: updated.name, updatedAt: updated.updatedAt } : p)).sort(byUpdated) : cur));
  }, []);

  const forgetPin = pinned.forget;
  const remove = useCallback(
    async (id: number) => {
      await api.deleteProject(id);
      setProjects((cur) => (cur ? cur.filter((p) => p.id !== id) : cur));
      forgetPin(id);
      forgetViewed(id);
    },
    [forgetPin],
  );

  const value = useMemo(() => ({ projects, error, refresh, create, rename, remove }), [projects, error, refresh, create, rename, remove]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProjects(): ProjectsState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useProjects outside ProjectsProvider');
  return v;
}
