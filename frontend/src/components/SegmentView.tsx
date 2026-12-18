import type { Segment } from '../lib/parse';

const Spinner = () => <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" aria-label="working" />;

export function SegmentView({ segment, onOpenFile }: { segment: Segment; onOpenFile?: (path: string) => void }) {
  switch (segment.kind) {
    case 'thought':
      return <p className="text-xs text-zinc-400">{segment.content}</p>;
    case 'message':
      return <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800">{segment.content}{!segment.done && <span className="ml-0.5 animate-pulse">▍</span>}</p>;
    case 'tool':
      return (
        <div className="flex items-center gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
          {segment.done ? '📖' : <Spinner />}
          <span>{segment.done ? 'Read' : 'Reading'} {segment.files.length > 0 ? segment.files.join(', ') : 'project files'}</span>
        </div>
      );
    case 'file':
      return (
        <details className="group overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
            {segment.done ? '✏️' : <Spinner />}
            <span className="truncate font-mono">{segment.path}</span>
            <span className="ml-auto text-zinc-400">{segment.done ? 'Edited' : 'Editing…'}</span>
            {onOpenFile && (
              <button type="button" className="rounded px-1.5 text-zinc-500 hover:bg-zinc-200" onClick={(e) => { e.preventDefault(); onOpenFile(segment.path); }}>
                open
              </button>
            )}
          </summary>
          <pre className="max-h-64 overflow-auto border-t border-zinc-100 bg-zinc-950 p-3 text-xs leading-5 text-zinc-100"><code>{segment.content}</code></pre>
        </details>
      );
    case 'error':
      return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{segment.content}</p>;
  }
}
