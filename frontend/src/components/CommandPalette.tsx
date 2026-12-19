import * as D from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import { FolderKanban, Home, LayoutTemplate, LogOut, Moon, Plus, Search, Settings, Sun, type LucideIcon } from 'lucide-react';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { usePinned } from '../lib/prefs';
import { useProjects } from '../lib/projects';
import { useTheme } from '../lib/theme';
import { timeAgo } from '../lib/time';
import { Kbd } from './ui/kbd';
import { modKey } from '../lib/platform';

interface PaletteState {
  open(): void;
  toggle(): void;
}
const Ctx = createContext<PaletteState>({ open: () => {}, toggle: () => {} });
export const useCommandPalette = (): PaletteState => useContext(Ctx);

const GROUP =
  '[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-fg-4';

function Item({ icon: Icon, children, onSelect, value, hint }: { icon: LucideIcon; children: ReactNode; onSelect(): void; value?: string; hint?: string }) {
  return (
    <Command.Item
      onSelect={onSelect}
      {...(value ? { value } : {})}
      className="flex cursor-default select-none items-center gap-3 rounded-xl px-2.5 py-2 text-sm text-fg-2 outline-none data-[selected=true]:bg-fg/[0.06] data-[selected=true]:text-fg"
    >
      <Icon size={16} className="shrink-0 text-fg-3" />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="shrink-0 text-xs text-fg-4">{hint}</span>}
    </Command.Item>
  );
}

function Palette({ open, onOpenChange }: { open: boolean; onOpenChange(o: boolean): void }) {
  const nav = useNavigate();
  const { logout } = useAuth();
  const { projects } = useProjects();
  const { resolved, toggle } = useTheme();
  const pinned = usePinned();
  const list = useMemo(() => [...(projects ?? [])].sort((a, b) => Number(pinned.isPinned(b.id)) - Number(pinned.isPinned(a.id))), [projects, pinned]);
  const go = (fn: () => void) => () => {
    onOpenChange(false);
    fn();
  };
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[60] animate-fade-in bg-black/40 backdrop-blur-[2px]" />
        <D.Content aria-describedby={undefined} className="fixed left-1/2 top-[13svh] z-[61] w-[calc(100vw-2rem)] max-w-[580px] -translate-x-1/2 animate-fade-in overflow-hidden rounded-2xl border border-line bg-surface shadow-float outline-none">
          <D.Title className="sr-only">Command menu</D.Title>
          <Command label="Command menu" loop>
            <div className="flex items-center gap-2.5 border-b border-line px-4">
              <Search size={16} className="shrink-0 text-fg-4" />
              <Command.Input autoFocus placeholder="Search projects and actions…" className="h-12 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-4" />
              <Kbd>Esc</Kbd>
            </div>
            <Command.List className="max-h-[min(400px,60svh)] overflow-y-auto p-2">
              <Command.Empty className="px-3 py-10 text-center text-sm text-fg-3">No results found.</Command.Empty>
              <Command.Group heading="Actions" className={GROUP}>
                <Item icon={Plus} onSelect={go(() => nav('/dashboard', { state: { focus: Date.now() } }))}>New project</Item>
                <Item icon={Home} onSelect={go(() => nav('/dashboard'))}>Dashboard</Item>
                <Item icon={FolderKanban} onSelect={go(() => nav('/projects'))}>All projects</Item>
                <Item icon={LayoutTemplate} onSelect={go(() => nav('/templates'))}>Templates</Item>
                <Item icon={Settings} onSelect={go(() => nav('/settings'))}>Settings</Item>
                <Item icon={resolved === 'dark' ? Sun : Moon} onSelect={go(toggle)} value="toggle theme dark light mode">
                  Switch to {resolved === 'dark' ? 'light' : 'dark'} mode
                </Item>
                <Item icon={LogOut} onSelect={go(() => { logout(); nav('/login'); })} value="log out sign out">Log out</Item>
              </Command.Group>
              {list.length > 0 && (
                <Command.Group heading="Projects" className={GROUP}>
                  {list.slice(0, 60).map((p) => (
                    <Item key={p.id} icon={FolderKanban} value={`${p.name} ${p.id}`} hint={timeAgo(p.updatedAt)} onSelect={go(() => nav(`/projects/${p.id}`))}>
                      {p.name}
                    </Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Ctrl/⌘+K anywhere in the signed-in app. */
export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  const value = useMemo(() => ({ open: () => setOpen(true), toggle: () => setOpen((o) => !o) }), []);
  return (
    <Ctx.Provider value={value}>
      {children}
      {session && <Palette open={open} onOpenChange={setOpen} />}
    </Ctx.Provider>
  );
}

export const PALETTE_HINT = `${modKey} K`;
