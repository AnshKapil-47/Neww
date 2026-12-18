import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import type { FileNode, ProjectSummary } from '../lib/types';
import { ChatPanel } from '../components/ChatPanel';
import { CodePanel } from '../components/CodePanel';
import { HeartMark } from '../components/Logo';
import { MembersDialog } from '../components/MembersDialog';
import { PreviewPanel } from '../components/PreviewPanel';

export function WorkspacePage() {
  const id = Number(useParams()['projectId']);
  const initialPrompt = (useLocation().state as { prompt?: string } | null)?.prompt;
  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<FileNode[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<'preview' | 'code'>('code');
  const [refreshKey, setRefreshKey] = useState(0);
  const [showMembers, setShowMembers] = useState(false);
  const [liveFile, setLiveFile] = useState<{ path: string; content: string; done: boolean } | null>(null);
  const polls = useRef<number[]>([]);

  useEffect(() => {
    api.getProject(id).then(setProject).catch((e) => setError(e instanceof ApiError ? (e.status === 403 || e.status === 404 ? 'Project not found, or you do not have access.' : e.message) : 'Could not load the project'));
  }, [id]);

  const loadFiles = useCallback(async () => {
    try { setFiles(await api.files(id)); } catch { /* shown by the code panel when a file is opened */ }
  }, [id]);
  useEffect(() => void loadFiles(), [loadFiles]);

  // Files are stored asynchronously through Kafka after a generation: re-check a few times.
  const onGenerated = useCallback(() => {
    polls.current.forEach(clearTimeout);
    polls.current = [0, 1500, 4000, 9000].map((ms) => window.setTimeout(() => { void loadFiles(); setRefreshKey((k) => k + 1); }, ms));
  }, [loadFiles]);
  useEffect(() => () => polls.current.forEach(clearTimeout), []);

  // While the model writes a file, show it in the Code tab as it appears.
  const onLiveFile = useCallback((f: { path: string; content: string; done: boolean } | null) => {
    setLiveFile(f);
    if (f) { setSelected(f.path); setTab('code'); }
  }, []);

  const openFile = useCallback((path: string) => { setSelected(path); setTab('code'); }, []);

  if (error) return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-zinc-700">{error}</p>
      <Link className="btn btn-dark" to="/">Back to projects</Link>
    </div>
  );
  if (!project) return <div className="flex min-h-screen items-center justify-center text-sm text-zinc-500">Loading…</div>;

  const canEdit = project.role === 'OWNER' || project.role === 'EDITOR';
  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/" title="All projects"><HeartMark size={26} /></Link>
          <h1 className="truncate font-medium">{project.name}</h1>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">{project.role}</span>
        </div>
        <button className="btn btn-outline" onClick={() => setShowMembers(true)}>Share</button>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="w-[380px] shrink-0 border-r border-zinc-200"><ChatPanel projectId={id} canEdit={canEdit} initialPrompt={initialPrompt} onGenerated={onGenerated} onOpenFile={openFile} onLiveFile={onLiveFile} /></aside>
        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex gap-1 border-b border-zinc-200 px-3 pt-2">
            {(['preview', 'code'] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`rounded-t-lg px-4 py-1.5 text-sm font-medium capitalize ${tab === t ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-500 hover:text-zinc-800'}`}>{t}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {tab === 'preview' ? <PreviewPanel projectId={id} canDeploy={canEdit} /> : <CodePanel projectId={id} files={files} selected={selected} onSelect={setSelected} refreshKey={refreshKey} live={liveFile} />}
          </div>
        </section>
      </div>
      {showMembers && <MembersDialog projectId={id} canManage={project.role === 'OWNER'} onClose={() => setShowMembers(false)} />}
    </div>
  );
}
