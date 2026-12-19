import { BookOpen, Brain, ChevronDown, Loader2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../../lib/cn';
import { Markdown } from '../../lib/markdown';
import type { Segment } from '../../lib/parse';
import { FileIcon } from './fileIcon';

type FileSeg = Extract<Segment, { kind: 'file' }>;
type Part = { kind: 'seg'; seg: Segment } | { kind: 'files'; files: FileSeg[] };

/** Consecutive file edits become one card, like a list of changes. */
function group(segments: Segment[]): Part[] {
  const parts: Part[] = [];
  for (const seg of segments) {
    const last = parts[parts.length - 1];
    if (seg.kind === 'file') {
      if (last?.kind === 'files') last.files.push(seg);
      else parts.push({ kind: 'files', files: [seg] });
    } else parts.push({ kind: 'seg', seg });
  }
  return parts;
}

const Spinner = ({ size = 13 }: { size?: number }) => <Loader2 size={size} className="shrink-0 animate-spin text-fg-3" aria-label="working" />;

function FilesCard({ files, onOpenFile }: { files: FileSeg[]; onOpenFile?: ((path: string) => void) | undefined }) {
  const working = files.some((f) => !f.done);
  const [all, setAll] = useState(false);
  const limit = 5;
  const shown = all || files.length <= limit ? files : files.slice(0, limit);
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-surface">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2 text-xs font-medium text-fg-3">
        {working ? <Spinner /> : <span className="h-1.5 w-1.5 rounded-full bg-success" />}
        {working ? 'Editing files…' : `Edited ${files.length} ${files.length === 1 ? 'file' : 'files'}`}
      </div>
      <ul>
        {shown.map((f, i) => (
          <li key={`${f.path}-${i}`}>
            <button type="button" onClick={() => onOpenFile?.(f.path)} className="flex w-full items-center gap-2.5 px-3 py-2 text-left outline-none transition-colors hover:bg-fg/[0.04] focus-visible:bg-fg/[0.06]">
              <FileIcon path={f.path} />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg-2">{f.path}</span>
              {f.done ? <span className="text-[11px] text-fg-4">Edited</span> : <Spinner size={12} />}
            </button>
          </li>
        ))}
      </ul>
      {files.length > limit && (
        <button type="button" onClick={() => setAll((a) => !a)} className="flex w-full items-center justify-center gap-1 border-t border-line py-1.5 text-xs text-fg-3 transition-colors hover:text-fg">
          {all ? 'Show less' : `Show ${files.length - limit} more`}
          <ChevronDown size={13} className={cn('transition-transform', all && 'rotate-180')} />
        </button>
      )}
    </div>
  );
}

function SegmentRow({ seg }: { seg: Segment }) {
  switch (seg.kind) {
    case 'thought':
      return seg.content.length > 90 ? (
        <details className="group text-xs text-fg-4">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden"><Brain size={13} /> Thought <ChevronDown size={12} className="transition-transform group-open:rotate-180" /></summary>
          <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{seg.content}</p>
        </details>
      ) : (
        <p className="flex items-center gap-1.5 text-xs text-fg-4"><Brain size={13} /> {seg.content}</p>
      );
    case 'message':
      return (
        <div>
          <Markdown text={seg.content} />
          {!seg.done && <span className="ml-0.5 inline-block h-4 w-[3px] translate-y-0.5 animate-caret rounded-full bg-fg-3" aria-hidden />}
        </div>
      );
    case 'tool':
      return (
        <p className="flex items-center gap-2 text-xs text-fg-3">
          {seg.done ? <BookOpen size={13} className="shrink-0" /> : <Spinner />}
          <span className="min-w-0 truncate">{seg.done ? 'Read' : 'Reading'} {seg.files.length > 0 ? seg.files.join(', ') : 'project files'}</span>
        </p>
      );
    case 'error':
      return (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3 py-2.5 text-sm text-danger-fg"><TriangleAlert size={16} className="mt-0.5 shrink-0" /> {seg.content}</p>
      );
    case 'file':
      return null; // handled by FilesCard
  }
}

/** One assistant turn: text, tool reads and file edits in the order the model produced them. */
export function MessageParts({ segments, onOpenFile }: { segments: Segment[]; onOpenFile?: ((path: string) => void) | undefined }) {
  return (
    <div className="space-y-3">
      {group(segments).map((p, i) => (p.kind === 'files' ? <FilesCard key={i} files={p.files} onOpenFile={onOpenFile} /> : <SegmentRow key={i} seg={p.seg} />))}
    </div>
  );
}
