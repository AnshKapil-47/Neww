import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { FileNode } from '../lib/types';

const CodeEditor = lazy(() => import('./CodeEditor'));

interface Props {
  projectId: number;
  files: FileNode[];
  selected: string | null;
  onSelect: (path: string) => void;
  /** bumps when files may have changed (after a generation) so the open file is re-read */
  refreshKey: number;
  /** file being streamed by the model; overrides the saved content of that path */
  live?: { path: string; content: string; done: boolean } | null;
}

export function CodePanel({ projectId, files, selected, onSelect, refreshKey, live }: Props) {
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sorted = useMemo(() => {
    const paths = new Set(files.map((f) => f.path));
    if (live) paths.add(live.path); // a file the model is creating shows up in the tree immediately
    return [...paths].sort((a, b) => a.localeCompare(b));
  }, [files, live]);
  const showLive = live && live.path === selected;
  const shown = showLive ? live.content : content;

  useEffect(() => {
    if (!selected || (live && live.path === selected && !live.done)) return; // streaming: nothing to fetch yet
    let cancelled = false;
    setError(null);
    api.fileContent(projectId, selected)
      .then((c) => !cancelled && setContent(c))
      .catch((e) => !cancelled && (setContent(null), setError(e instanceof ApiError ? e.message : 'Could not load the file')));
    return () => { cancelled = true; };
  }, [projectId, selected, refreshKey, live?.done]);

  return (
    <div className="flex h-full min-h-0">
      <nav className="w-60 shrink-0 overflow-y-auto border-r border-zinc-200 bg-zinc-50 p-2 text-sm">
        {sorted.length === 0 && <p className="p-2 text-zinc-500">No files yet.</p>}
        {sorted.map((p) => {
          const depth = p.split('/').length - 1;
          return (
            <button
              key={p}
              onClick={() => onSelect(p)}
              style={{ paddingLeft: 8 + depth * 10 }}
              className={`block w-full truncate rounded-md py-1 pr-2 text-left font-mono text-xs hover:bg-zinc-200 ${p === selected ? 'bg-zinc-200 font-semibold' : 'text-zinc-700'}`}
              title={p}
            >
              {p}
            </button>
          );
        })}
      </nav>
      <div className="relative min-w-0 flex-1 overflow-hidden bg-zinc-950">
        {!selected && <p className="p-6 text-sm text-zinc-400">Select a file to view it.</p>}
        {error && !showLive && <p className="p-6 text-sm text-red-400">{error}</p>}
        {showLive && <div className="absolute right-4 top-2 z-10 rounded-full bg-amber-500/20 px-3 py-1 text-xs text-amber-200">{live.done ? 'Edited just now' : 'Writing…'}</div>}
        {selected && shown !== null && (showLive || !error) && (
          <Suspense fallback={<p className="p-6 text-sm text-zinc-400">Loading editor…</p>}>
            <div className="h-full"><CodeEditor path={selected} value={shown} streaming={!!showLive && !live.done} /></div>
          </Suspense>
        )}
      </div>
    </div>
  );
}
