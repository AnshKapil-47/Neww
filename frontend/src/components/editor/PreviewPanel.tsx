import { ExternalLink, Globe, Laptop, Loader2, Play, RefreshCw, Smartphone, Tablet, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../lib/cn';
import { Button } from '../ui/button';
import { Tip } from '../ui/tooltip';

type Device = 'desktop' | 'tablet' | 'mobile';
const DEVICES: { id: Device; label: string; icon: typeof Laptop; width: string }[] = [
  { id: 'desktop', label: 'Desktop', icon: Laptop, width: '100%' },
  { id: 'tablet', label: 'Tablet', icon: Tablet, width: '768px' },
  { id: 'mobile', label: 'Mobile', icon: Smartphone, width: '390px' },
];

interface Props {
  projectId: number;
  canDeploy: boolean;
  /** increments when the top bar's "Run preview" is pressed */
  runToken: number;
  onRunningChange?: (running: boolean) => void;
}

/** Live preview of the app: the workspace service starts a container and returns its address. */
export function PreviewPanel({ projectId, canDeploy, runToken, onRunningChange }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [device, setDevice] = useState<Device>('desktop');
  const [seconds, setSeconds] = useState(0);
  const busyRef = useRef(false);

  const deploy = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    onRunningChange?.(true);
    try {
      setUrl((await api.deploy(projectId)).previewUrl);
      setNonce((n) => n + 1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not start the preview');
    } finally {
      busyRef.current = false;
      setBusy(false);
      onRunningChange?.(false);
    }
  }, [projectId, onRunningChange]);

  useEffect(() => {
    if (runToken > 0 && canDeploy) void deploy();
  }, [runToken]);

  useEffect(() => {
    if (!busy) return setSeconds(0);
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const dev = DEVICES.find((d) => d.id === device)!;
  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-3">
        <div className="flex rounded-lg bg-fg/[0.06] p-0.5" role="group" aria-label="Device size">
          {DEVICES.map(({ id, label, icon: Icon }) => (
            <Tip key={id} label={label}>
              <button type="button" aria-label={label} aria-pressed={device === id} onClick={() => setDevice(id)} className={cn('grid h-7 w-8 place-items-center rounded-md text-fg-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/50', device === id ? 'bg-surface text-fg shadow-surface' : 'hover:text-fg')}>
                <Icon size={15} />
              </button>
            </Tip>
          ))}
        </div>
        <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 text-xs text-fg-3">
          <Globe size={13} className="shrink-0 text-fg-4" />
          <span className="truncate">{url ?? (busy ? 'Starting…' : 'Preview is not running')}</span>
        </div>
        <Tip label="Reload"><Button variant="ghost" size="icon" aria-label="Reload preview" disabled={!url} onClick={() => setNonce((n) => n + 1)}><RefreshCw size={15} /></Button></Tip>
        <Tip label="Open in new tab"><a aria-label="Open preview in a new tab" aria-disabled={!url} href={url ?? undefined} target="_blank" rel="noreferrer" className={cn('grid h-8 w-8 place-items-center rounded-full text-fg-2 transition-colors hover:bg-fg/[0.06] hover:text-fg', !url && 'pointer-events-none opacity-50')}><ExternalLink size={15} /></a></Tip>
        <Button size="sm" variant={url ? 'outline' : 'primary'} disabled={busy || !canDeploy} onClick={() => void deploy()}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={13} fill="currentColor" />}
          {busy ? 'Starting…' : url ? 'Redeploy' : 'Run preview'}
        </Button>
      </div>

      {error && (
        <div role="alert" className="m-3 flex items-start gap-2.5 rounded-xl bg-danger/10 px-3.5 py-3 text-sm text-danger-fg">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1"><p className="font-medium">Couldn’t start the preview</p><p className="mt-0.5 break-words opacity-90">{error}</p></div>
          <Button size="sm" variant="outline" onClick={() => void deploy()} disabled={busy || !canDeploy}>Retry</Button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto bg-depth p-0">
        {url ? (
          <div className={cn('mx-auto h-full transition-[max-width] duration-300', device !== 'desktop' && 'py-4')} style={{ maxWidth: dev.width }}>
            <iframe key={nonce} src={url} title="App preview" className={cn('h-full w-full border-0 bg-white', device !== 'desktop' && 'rounded-2xl border border-line shadow-float')} />
          </div>
        ) : (
          <div className="grid h-full place-items-center px-6 text-center">
            <div className="max-w-xs">
              <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-orange via-brand-red to-brand-blue text-white shadow-surface">
                {busy ? <Loader2 size={22} className="animate-spin" /> : <Play size={20} fill="currentColor" />}
              </span>
              <p className="font-medium text-fg-heading">{busy ? 'Booting a preview container…' : 'See your app live'}</p>
              <p className="mt-1 text-sm text-fg-3">
                {busy ? `This can take up to a minute. ${seconds}s so far.` : canDeploy ? 'Run the preview to open your app in a live container. You can switch between desktop, tablet and phone sizes.' : 'The preview hasn’t been started for this project yet.'}
              </p>
              {!busy && canDeploy && <Button className="mt-5" onClick={() => void deploy()}><Play size={13} fill="currentColor" /> Run preview</Button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
