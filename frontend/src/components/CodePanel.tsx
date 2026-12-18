import { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { FileNode } from '../lib/types';

interface Props {
  projectId: number;
  files: FileNode[];
  selected: string | null;
  onSelect: (path: string) => void;
  /** bumps when files may have changed (after a generation) so the open file is re-read */
  refreshKey: number;
}

export function CodePanel({ projectId, files, selected, onSelect, refreshKey }: Props) {
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sorted = useMemo(() => [...files].map((f) => f.path).sort((a, b) => a.localeCompare(b)), [files]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setError(null);
    api.fileContent(projectId, selected)
      .then((c) => !cancelled && setContent(c))
      .catch((e) => !cancelled && (setContent(null), setError(e instanceof ApiError ? e.message : 'Could not load the file')));
    return () => { cancelled = true; };
  }, [projectId, selected, refreshKey]);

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
      <div className="min-w-0 flex-1 overflow-auto bg-zinc-950">
        {!selected && <p className="p-6 text-sm text-zinc-400">Select a file to view it.</p>}
        {error && <p className="p-6 text-sm text-red-400">{error}</p>}
        {selected && content !== null && !error && (
          <pre className="p-4 text-xs leading-5 text-zinc-100">
            {content.split('\n').map((line, i) => (
              <div key={i} className="flex"><span className="w-10 shrink-0 select-none pr-3 text-right text-zinc-600">{i + 1}</span><code className="whitespace-pre">{line}</code></div>
            ))}
          </pre>
        )}
      </div>
    </div>
  );
}
