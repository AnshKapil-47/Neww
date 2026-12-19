import { Code2, MessageSquare } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ChatPanel } from '../components/editor/ChatPanel';
import { CodePanel } from '../components/editor/CodePanel';
import { EditorTopBar, type EditorView } from '../components/editor/EditorTopBar';
import { PreviewPanel } from '../components/editor/PreviewPanel';
import { ShareDialog } from '../components/editor/ShareDialog';
import { buttonVariants } from '../components/ui/button';
import { Skeleton } from '../components/ui/skeleton';
import { api, ApiError } from '../lib/api';
import { BRAND } from '../lib/brand';
import { cn } from '../lib/cn';
import { loadNumber, markViewed, saveNumber } from '../lib/prefs';
import type { FileNode, ProjectSummary } from '../lib/types';

const MIN_CHAT = 320;
const MAX_CHAT = 760;

export function WorkspacePage() {
  const id = Number(useParams()['projectId']);
  const initialPrompt = (useLocation().state as { prompt?: string } | null)?.prompt;
  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<FileNode[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<EditorView>('code');
  const [refreshKey, setRefreshKey] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [liveFile, setLiveFile] = useState<{ path: string; content: string; done: boolean } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [previewStarting, setPreviewStarting] = useState(false);
  const [runToken, setRunToken] = useState(0);
  const [pane, setPane] = useState<'chat' | 'work'>('chat');
  const [chatW, setChatW] = useState(() => loadNumber('chatWidth', 420, MIN_CHAT, MAX_CHAT));
  const [dragging, setDragging] = useState(false);
  const polls = useRef<number[]>([]);
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setProject(null);
    setError(null);
    api.getProject(id)
      .then((p) => {
        setProject(p);
        markViewed(p.id);
      })
      .catch((e) => setError(e instanceof ApiError ? (e.status === 403 || e.status === 404 ? 'Project not found, or you do not have access.' : e.message) : 'Could not load the project'));
  }, [id]);

  useEffect(() => {
    document.title = project ? `${project.name} · ${BRAND}` : BRAND;
    return () => void (document.title = `${BRAND} — build apps by chatting`);
  }, [project]);

  const loadFiles = useCallback(async () => {
    try { setFiles(await api.files(id)); } catch { /* shown by the code panel when a file is opened */ }
  }, [id]);
  useEffect(() => void loadFiles(), [loadFiles]);

  // Open a file by default so the editor is never an empty pane: the app entry point if there is one.
  useEffect(() => {
    if (selected || files.length === 0) return;
    const paths = files.map((f) => f.path);
    const pick = ['src/App.tsx', 'src/App.jsx', 'src/main.tsx', 'index.html'].find((p) => paths.includes(p)) ?? paths[0];
    if (pick) setSelected(pick);
  }, [files, selected]);

  // Files are stored asynchronously through Kafka after a generation: re-check a few times.
  const onGenerated = useCallback(() => {
    polls.current.forEach(clearTimeout);
    polls.current = [0, 1500, 4000, 9000].map((ms) => window.setTimeout(() => { void loadFiles(); setRefreshKey((k) => k + 1); }, ms));
  }, [loadFiles]);
  useEffect(() => () => polls.current.forEach(clearTimeout), []);

  // While the model writes a file, show it in the Code view as it appears.
  const onLiveFile = useCallback((f: { path: string; content: string; done: boolean } | null) => {
    setLiveFile(f);
    if (f) { setSelected(f.path); setView('code'); }
  }, []);

  const openFile = useCallback((path: string) => { setSelected(path); setView('code'); setPane('work'); }, []);
  const runPreview = useCallback(() => { setView('preview'); setPane('work'); setRunToken((t) => t + 1); }, []);

  // ---- resizable chat column ----
  const clampW = (w: number): number => {
    const total = row.current?.clientWidth ?? 1200;
    return Math.round(Math.min(Math.max(w, MIN_CHAT), Math.min(MAX_CHAT, total - 380)));
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const left = row.current?.getBoundingClientRect().left ?? 0;
    setChatW(clampW(e.clientX - left));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
    saveNumber('chatWidth', chatW);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 48 : 16;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = clampW(chatW + (e.key === 'ArrowRight' ? step : -step));
    setChatW(next);
    saveNumber('chatWidth', next);
  };

  if (error) {
    return (
      <div className="grid min-h-svh place-items-center bg-canvas p-6 text-center">
        <div>
          <p className="text-lg font-semibold text-fg-heading">{error}</p>
          <p className="mt-1 text-sm text-fg-3">Check the link, or ask the owner to invite you.</p>
          <Link className={cn(buttonVariants(), 'mt-6')} to="/dashboard">Back to projects</Link>
        </div>
      </div>
    );
  }
  if (!project) {
    return (
      <div className="flex h-svh flex-col bg-canvas" aria-busy>
        <div className="flex h-12 items-center gap-3 border-b border-line px-3"><Skeleton className="h-6 w-6 rounded-full" /><Skeleton className="h-4 w-40" /></div>
        <div className="flex min-h-0 flex-1"><div className="w-[420px] space-y-4 border-r border-line p-5"><Skeleton className="ml-auto h-10 w-2/3" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-20" /></div><Skeleton className="m-4 flex-1 rounded-2xl" /></div>
      </div>
    );
  }

  const canEdit = project.role === 'OWNER' || project.role === 'EDITOR';
  return (
    <div className="flex h-svh flex-col bg-canvas text-fg">
      <EditorTopBar project={project} view={view} onView={setView} generating={generating} previewStarting={previewStarting} onShare={() => setShareOpen(true)} onRunPreview={runPreview} />

      <div role="tablist" aria-label="Panel" className="flex shrink-0 border-b border-line md:hidden">
        {([['chat', 'Chat', MessageSquare], ['work', view === 'code' ? 'Code' : 'Preview', Code2]] as const).map(([k, text, Icon]) => (
          <button key={k} role="tab" aria-selected={pane === k} onClick={() => setPane(k)} className={cn('flex h-10 flex-1 items-center justify-center gap-1.5 border-b-2 text-sm transition-colors', pane === k ? 'border-fg text-fg-heading' : 'border-transparent text-fg-3')}>
            <Icon size={15} /> {text}
          </button>
        ))}
      </div>

      <div ref={row} className="flex min-h-0 flex-1" style={{ '--chat-w': `${chatW}px` } as CSSProperties}>
        <aside aria-label="Chat" className={cn('min-h-0 min-w-0 shrink-0 md:block md:w-[var(--chat-w)]', pane === 'chat' ? 'block w-full' : 'hidden')}>
          <ChatPanel projectId={id} canEdit={canEdit} initialPrompt={initialPrompt} onGenerated={onGenerated} onOpenFile={openFile} onLiveFile={onLiveFile} onBusyChange={setGenerating} />
        </aside>

        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize chat"
          aria-valuemin={MIN_CHAT}
          aria-valuemax={MAX_CHAT}
          aria-valuenow={chatW}
          tabIndex={0}
          data-dragging={dragging}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onKeyDown={onKey}
          className="split-handle hidden outline-none focus-visible:bg-accent md:block"
        />

        <section aria-label="Workspace" className={cn('min-h-0 min-w-0 flex-1 flex-col', pane === 'work' ? 'flex' : 'hidden md:flex', dragging && 'pointer-events-none select-none')}>
          <div className={cn('min-h-0 flex-1', view === 'code' ? 'block' : 'hidden')}>
            <CodePanel projectId={id} files={files} selected={selected} onSelect={setSelected} refreshKey={refreshKey} live={liveFile} />
          </div>
          <div className={cn('min-h-0 flex-1', view === 'preview' ? 'block' : 'hidden')}>
            <PreviewPanel projectId={id} canDeploy={canEdit} runToken={runToken} onRunningChange={setPreviewStarting} />
          </div>
          <div role="tablist" aria-label="View" className="flex shrink-0 border-t border-line md:hidden">
            {(['code', 'preview'] as const).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn('h-10 flex-1 text-sm capitalize transition-colors', view === v ? 'font-medium text-fg-heading' : 'text-fg-3')}>{v}</button>
            ))}
          </div>
        </section>
      </div>

      <ShareDialog open={shareOpen} onOpenChange={setShareOpen} projectId={id} projectName={project.name} canManage={project.role === 'OWNER'} />
    </div>
  );
}
