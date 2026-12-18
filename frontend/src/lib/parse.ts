import type { ChatEvent } from './types';

/** What the chat panel renders: one entry per tag the model emitted. */
export type Segment =
  | { kind: 'message'; content: string; done: boolean }
  | { kind: 'tool'; files: string[]; content: string; done: boolean }
  | { kind: 'file'; path: string; content: string; done: boolean }
  | { kind: 'thought'; content: string; done: true }
  | { kind: 'error'; content: string; done: true };

const TAG = /<(message|file|tool)([^>]*)>/i;
const attr = (attrs: string, name: 'path' | 'args'): string | undefined => new RegExp(`${name}="([^"]+)"`).exec(attrs)?.[1];

/**
 * Turns the (possibly still streaming) text into segments, same tag grammar as the backend
 * LlmResponseParser: <message>, <file path="...">, <tool args="...">. A tag without its closing
 * tag yet is returned with done=false so the UI can show it in progress. Text outside tags is ignored,
 * except an "Error: ..." frame (sent by the server when generation fails), which becomes an error segment.
 */
export function parseStream(text: string): Segment[] {
  const out: Segment[] = [];
  let rest = text;
  for (;;) {
    const open = TAG.exec(rest);
    if (!open) {
      const err = /(?:^|\n)Error: (.+)$/s.exec(rest.trim());
      if (err) out.push({ kind: 'error', content: err[1]!.charAt(0).toUpperCase() + err[1]!.slice(1), done: true });
      break;
    }
    const name = open[1]!.toLowerCase();
    const attrs = open[2] ?? '';
    const after = rest.slice(open.index + open[0].length);
    const close = new RegExp(`</${name}>`, 'i').exec(after);
    const content = (close ? after.slice(0, close.index) : after).trim();
    const done = close !== null;
    if (name === 'message') out.push({ kind: 'message', content, done });
    else if (name === 'tool') out.push({ kind: 'tool', files: (attr(attrs, 'args') ?? '').split(',').map((s) => s.trim()).filter(Boolean), content, done });
    else out.push({ kind: 'file', path: attr(attrs, 'path') ?? '(unnamed file)', content, done });
    if (!close) break;
    rest = after.slice(close.index + close[0].length);
  }
  return out;
}

/** Saved assistant events (from GET /chat/projects/{id}) to the same segment type. */
export function segmentsFromEvents(events: ChatEvent[]): Segment[] {
  const sorted = [...events].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
  const out: Segment[] = [];
  for (const e of sorted) {
    const content = e.content ?? '';
    switch (e.type) {
      case 'THOUGHT':
        out.push({ kind: 'thought', content, done: true });
        break;
      case 'MESSAGE':
        out.push({ kind: 'message', content, done: true });
        break;
      case 'TOOL_LOG':
        out.push({ kind: 'tool', files: (e.metadata ?? '').split(',').map((s) => s.trim()).filter(Boolean), content, done: true });
        break;
      case 'FILE_EDIT':
        out.push({ kind: 'file', path: e.filePath ?? '(unnamed file)', content, done: true });
        break;
    }
  }
  return out;
}

/** Name for a new project made from the first prompt. */
export function projectNameFromPrompt(prompt: string): string {
  const oneLine = prompt.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= 40) return oneLine || 'Untitled project';
  const cut = oneLine.slice(0, 40);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 15 ? cut.lastIndexOf(' ') : 40)}…`;
}
