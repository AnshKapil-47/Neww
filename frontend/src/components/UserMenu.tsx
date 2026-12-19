import { Keyboard, LogOut, Monitor, Moon, Settings, Sun } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useTheme, type Theme } from '../lib/theme';
import { ShortcutsDialog } from './ShortcutsDialog';
import { Avatar } from './ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown';

interface Props {
  trigger: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  /** extra items rendered above the account section (e.g. navigation in the editor) */
  extra?: ReactNode;
}

/** Account menu: profile, settings, theme, shortcuts and sign out. Shared by the sidebar and the editor. */
export function UserMenu({ trigger, side = 'top', align = 'start', extra }: Props) {
  const { session, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const nav = useNavigate();
  const [shortcuts, setShortcuts] = useState(false);
  if (!session) return <>{trigger}</>;
  const display = session.name ?? session.username;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent side={side} align={align} className="w-64">
          {extra}
          {extra && <DropdownMenuSeparator />}
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <Avatar name={display} size={32} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-fg-heading">{display}</p>
              <p className="truncate text-xs text-fg-3">{session.username}</p>
            </div>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => nav('/settings')}><Settings size={15} /> Settings</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setShortcuts(true)}><Keyboard size={15} /> Keyboard shortcuts</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Appearance</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
            <DropdownMenuRadioItem value="light"><Sun size={15} /> Light</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark"><Moon size={15} /> Dark</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system"><Monitor size={15} /> System</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => { logout(); nav('/login'); }}><LogOut size={15} /> Log out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
    </>
  );
}
