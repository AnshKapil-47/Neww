import { CreditCard, ExternalLink, Keyboard, LogOut, Monitor, Moon, Sun, User } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ShortcutsDialog } from '../components/ShortcutsDialog';
import { Avatar } from '../components/ui/avatar';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { useProjects } from '../lib/projects';
import { useTheme, type Theme } from '../lib/theme';
import type { Subscription } from '../lib/types';

function Card({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-surface sm:p-6">
      <h2 className="text-base font-semibold text-fg-heading">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-fg-3">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function SettingsLayout() {
  const tab = 'flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm text-fg-2 transition-colors hover:bg-fg/[0.06] hover:text-fg';
  return (
    <div className="mx-auto w-full max-w-[960px] px-5 py-8 sm:px-8 sm:py-10">
      <h1 className="text-2xl font-semibold text-fg-heading" style={{ letterSpacing: '-0.03em' }}>Settings</h1>
      <div className="mt-8 grid gap-8 md:grid-cols-[190px_1fr]">
        <nav aria-label="Settings" className="flex gap-1 md:flex-col">
          <NavLink to="/settings" end className={({ isActive }) => cn(tab, isActive && 'bg-fg/[0.07] font-medium text-fg-heading')}><User size={16} /> Account</NavLink>
          <NavLink to="/settings/plan" className={({ isActive }) => cn(tab, isActive && 'bg-fg/[0.07] font-medium text-fg-heading')}><CreditCard size={16} /> Plans &amp; usage</NavLink>
        </nav>
        <div className="min-w-0 space-y-5"><Outlet /></div>
      </div>
    </div>
  );
}

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

function ThemePreview({ kind }: { kind: Theme }) {
  const light = (
    <div className="h-full w-full bg-[#fbfaf8] p-2"><div className="mb-1.5 h-1.5 w-8 rounded-full bg-black/25" /><div className="h-6 rounded-md bg-white shadow-sm ring-1 ring-black/5" /></div>
  );
  const dark = (
    <div className="h-full w-full bg-[#1d1d1c] p-2"><div className="mb-1.5 h-1.5 w-8 rounded-full bg-white/40" /><div className="h-6 rounded-md bg-[#272726] ring-1 ring-white/10" /></div>
  );
  if (kind === 'light') return light;
  if (kind === 'dark') return dark;
  return (
    <div className="relative h-full w-full">
      {light}
      <div className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">{dark}</div>
    </div>
  );
}

export function AccountSettings() {
  const { session, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const nav = useNavigate();
  const [shortcuts, setShortcuts] = useState(false);
  if (!session) return null;
  const display = session.name ?? session.username;
  return (
    <>
      <Card title="Profile">
        <div className="flex items-center gap-4">
          <Avatar name={display} size={56} />
          <div className="min-w-0"><p className="truncate font-medium text-fg-heading">{display}</p><p className="truncate text-sm text-fg-3">{session.username}</p></div>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-fg-heading">Name</span><Input value={session.name ?? ''} readOnly disabled /></label>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-fg-heading">Email</span><Input value={session.username} readOnly disabled /></label>
        </div>
        <p className="mt-3 text-xs text-fg-4">Profile details are set when you sign up and can’t be edited here yet.</p>
      </Card>

      <Card title="Appearance" description="Choose how the app looks on this device.">
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-3">
          {THEMES.map(({ value, label, icon: Icon }) => (
            <button key={value} type="button" role="radio" aria-checked={theme === value} onClick={() => setTheme(value)} className={cn('group rounded-xl border p-1.5 text-left outline-none transition-[border-color,box-shadow] focus-visible:ring-2 focus-visible:ring-accent/60', theme === value ? 'border-accent ring-2 ring-accent/25' : 'border-line hover:border-line-strong')}>
              <div className="aspect-[16/10] overflow-hidden rounded-lg border border-line"><ThemePreview kind={value} /></div>
              <div className="flex items-center gap-1.5 px-1.5 pb-1 pt-2 text-sm font-medium text-fg-heading"><Icon size={14} className="text-fg-3" /> {label}</div>
            </button>
          ))}
        </div>
      </Card>

      <Card title="Account">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setShortcuts(true)}><Keyboard size={15} /> Keyboard shortcuts</Button>
          <Button variant="outline" onClick={() => { logout(); nav('/login'); }}><LogOut size={15} /> Log out</Button>
        </div>
      </Card>
      <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
    </>
  );
}

const fmt = (n: number | null | undefined): string => (n == null ? '—' : n.toLocaleString());

function Meter({ value, max }: { value: number; max: number }) {
  const pct = Math.min(100, Math.round((value / Math.max(max, 1)) * 100));
  return (
    <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} className="h-2 overflow-hidden rounded-full bg-fg/[0.08]">
      <div className={cn('h-full rounded-full', pct >= 90 ? 'bg-danger' : 'bg-gradient-to-r from-brand-blue via-brand-pink to-brand-orange')} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function PlanSettings() {
  const { projects } = useProjects();
  const [sub, setSub] = useState<Subscription | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    api.subscription().then((s) => live && setSub(s)).catch((e) => live && setError(e instanceof ApiError ? e.message : 'Could not load your plan'));
    return () => { live = false; };
  }, []);

  async function manageBilling() {
    setBusy(true);
    try {
      const { portalUrl } = await api.billingPortal();
      if (portalUrl) window.location.assign(portalUrl);
      else toast.error('Billing portal is not available.');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Could not open the billing portal');
    } finally {
      setBusy(false);
    }
  }

  if (error) return <div role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger-fg">{error}</div>;
  if (!sub) return <div className="space-y-5"><Skeleton className="h-40 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></div>;

  const plan = sub.plan;
  const owned = (projects ?? []).filter((p) => p.role === 'OWNER').length;
  const price = plan?.price && plan.price !== '0' ? plan.price : 'Free';
  return (
    <>
      <Card title="Current plan">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-2xl font-semibold capitalize text-fg-heading" style={{ letterSpacing: '-0.03em' }}>{(plan?.name ?? 'Free').toLowerCase()}</p>
            <p className="mt-0.5 text-sm text-fg-3">{price}{sub.status ? ` · ${sub.status.toLowerCase().replace('_', ' ')}` : ''}{sub.currentPeriodEnd ? ` · renews ${new Date(sub.currentPeriodEnd).toLocaleDateString()}` : ''}</p>
          </div>
          {sub.status && <Button variant="outline" onClick={() => void manageBilling()} disabled={busy}><ExternalLink size={15} /> Manage billing</Button>}
        </div>
      </Card>

      <Card title="Usage" description="What your plan includes and how much you have used.">
        <dl className="space-y-6">
          <div>
            <div className="mb-2 flex items-baseline justify-between text-sm"><dt className="font-medium text-fg-heading">Projects</dt><dd className="text-fg-3">{owned} of {plan?.maxProjects == null ? 'unlimited' : fmt(plan.maxProjects)}</dd></div>
            {plan?.maxProjects != null && <Meter value={owned} max={plan.maxProjects} />}
          </div>
          <div>
            <div className="mb-2 flex items-baseline justify-between text-sm"><dt className="font-medium text-fg-heading">AI usage per day</dt><dd className="text-fg-3">{plan?.unlimitedAi ? 'Unlimited' : plan?.maxTokensPerDay == null ? '—' : `${fmt(plan.maxTokensPerDay)} tokens`}</dd></div>
            <p className="text-sm text-fg-3">{sub.tokensUsedThisCycle == null ? 'No usage recorded yet.' : `${fmt(sub.tokensUsedThisCycle)} tokens used this billing cycle.`}</p>
          </div>
        </dl>
      </Card>
    </>
  );
}
