import { Check, Copy, Loader2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { api, ApiError } from '../../lib/api';
import type { FileNode } from '../../lib/types';
import { Button } from '../ui/button';
import { Tip } from '../ui/tooltip';
import { FileIcon } from './fileIcon';
import { FileTree } from './FileTree';

const CodeEditor = lazy(() => import('../CodeEditor'));

interface Props {
  projectId: number;
  files: FileNode[];
  selected: string | null;
  onSelect: (path: string) => void;
  /** bumps when files may have changed (after a generation) so the open file is re-read */
  refreshKey: number;
  /** file being streamed by the model; overrides the saved content of that path */
  live?: { path: string; content: string; done: boolean } | null | undefined;
}

export function CodePanel({ projectId, files, selected, onSelect, refreshKey, live }: Props) {
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const paths = useMemo(() => {
    const set = new Set(files.map((f) => f.path));
    if (live) set.add(live.path); // a file the model is creating shows up in the tree immediately
    return [...set];
  }, [files, live]);
  const showLive = !!live && live.path === selected;
  const writing = showLive && !live.done;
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

  async function copy() {
    if (shown === null) return;
    try {
      await navigator.clipboard.writeText(shown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error('Could not copy the code');
    }
  }

  return (
    <div className="flex h-full min-h-0">
      <div className="hidden w-[232px] shrink-0 border-r border-line bg-canvas sm:block">
        <FileTree paths={paths} selected={selected} onSelect={onSelect} writing={writing ? (live?.path ?? null) : null} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col bg-surface">
        {selected ? (
          <>
            <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3.5">
              <FileIcon path={selected} />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg-2" title={selected}>{selected}</span>
              {showLive && (
                <span className="flex items-center gap-1.5 rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-medium text-fg-attention">
                  {writing && <Loader2 size={11} className="animate-spin" />}
                  {writing ? 'Writing…' : 'Edited just now'}
                </span>
              )}
              <Tip label={copied ? 'Copied' : 'Copy code'}>
                <Button variant="ghost" size="icon-sm" aria-label="Copy code" disabled={shown === null} onClick={() => void copy()}>{copied ? <Check size={14} /> : <Copy size={14} />}</Button>
              </Tip>
            </div>
            <div className="min-h-0 flex-1">
              {error && !showLive && <p role="alert" className="p-6 text-sm text-danger-fg">{error}</p>}
              {shown !== null && (showLive || !error) && (
                <Suspense fallback={<p className="p-6 text-sm text-fg-3">Loading editor…</p>}>
                  <CodeEditor path={selected} value={shown} streaming={writing} />
                </Suspense>
              )}
              {shown === null && !error && <div className="grid h-full place-items-center text-sm text-fg-3"><Loader2 size={18} className="animate-spin" /></div>}
            </div>
          </>
        ) : (
          <div className="grid h-full place-items-center px-6 text-center">
            <div>
              <p className="font-medium text-fg-heading">{paths.length === 0 ? 'No files yet' : 'Select a file'}</p>
              <p className="mt-1 text-sm text-fg-3">{paths.length === 0 ? 'Ask for something in the chat and the code will appear here.' : 'Pick a file from the list to read its code.'}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
