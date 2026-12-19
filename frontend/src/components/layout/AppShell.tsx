import * as D from '@radix-ui/react-dialog';
import { Menu } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { loadFlag, saveFlag } from '../../lib/prefs';
import { Button } from '../ui/button';
import { Logo } from '../ui/logo';
import { ThemeToggle } from '../ThemeToggle';
import { Sidebar } from './Sidebar';

/** Signed-in layout: sidebar on the left, the page in a rounded panel on the right (a drawer on small screens). */
export function AppShell() {
  const [collapsed, setCollapsed] = useState(() => loadFlag('sidebar.collapsed', false));
  const [drawer, setDrawer] = useState(false);
  const { pathname } = useLocation();

  const toggle = useCallback(() => {
    setCollapsed((c) => {
      saveFlag('sidebar.collapsed', !c);
      return !c;
    });
  }, []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [toggle]);

  useEffect(() => setDrawer(false), [pathname]);

  return (
    <div className="flex h-svh bg-depth text-fg">
      <div className="hidden md:block">
        <Sidebar collapsed={collapsed} onToggle={toggle} />
      </div>

      <D.Root open={drawer} onOpenChange={setDrawer}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-50 animate-fade-in bg-black/40 md:hidden" />
          <D.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 animate-fade-in shadow-float outline-none md:hidden">
            <D.Title className="sr-only">Navigation</D.Title>
            <Sidebar collapsed={false} onNavigate={() => setDrawer(false)} />
          </D.Content>
        </D.Portal>
      </D.Root>

      <div className="flex min-w-0 flex-1 flex-col md:py-2 md:pr-2">
        <header className="flex h-12 shrink-0 items-center justify-between px-3 md:hidden">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-md" aria-label="Open menu" onClick={() => setDrawer(true)}><Menu size={19} /></Button>
            <Logo to="/dashboard" size={22} />
          </div>
          <ThemeToggle />
        </header>
        <main id="main" className="min-h-0 flex-1 overflow-y-auto bg-canvas md:rounded-2xl md:border md:border-line md:shadow-surface">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
