import { Fragment, type ReactNode } from 'react';

export type Block =
  | { t: 'p'; text: string }
  | { t: 'h'; level: number; text: string }
  | { t: 'ul' | 'ol'; items: string[] }
  | { t: 'code'; lang: string; text: string };

const FENCE = /^\s*```\s*([\w+-]*)\s*$/;
const HEADING = /^(#{1,4})\s+(.*)$/;
const ITEM = /^\s*([-*•]|\d+[.)])\s+(.*)$/;

/** Splits assistant text into blocks. Tolerates unfinished input (a code fence that has not been closed yet). */
export function parseBlocks(src: string): Block[] {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { t: 'ul' | 'ol'; items: string[] } | null = null;
  const flush = (): void => {
    if (para.length) blocks.push({ t: 'p', text: para.join('\n') });
    if (list) blocks.push(list);
    para = [];
    list = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      for (i++; i < lines.length && !FENCE.test(lines[i] ?? ''); i++) body.push(lines[i] ?? '');
      blocks.push({ t: 'code', lang: fence[1] ?? '', text: body.join('\n') });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    const h = HEADING.exec(line);
    if (h) {
      flush();
      blocks.push({ t: 'h', level: h[1]!.length, text: h[2] ?? '' });
      continue;
    }
    const item = ITEM.exec(line);
    if (item) {
      const kind = /\d/.test(item[1]!) ? 'ol' : 'ul';
      if (para.length) flush();
      if (list && list.t !== kind) flush();
      list ??= { t: kind, items: [] };
      list.items.push(item[2] ?? '');
      continue;
    }
    if (list && /^\s{2,}\S/.test(line)) {
      list.items[list.items.length - 1] += ` ${line.trim()}`; // wrapped list item
      continue;
    }
    if (list) flush();
    para.push(line);
  }
  flush();
  return blocks;
}

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)|(\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\))/g;

/** Inline formatting: `code`, **bold**, *italic*, [links](https://…). Everything else stays plain text (React escapes it). */
export function renderInline(text: string, keyBase = 'i'): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    const key = `${keyBase}-${n++}`;
    const tok = m[0];
    if (m[1]) out.push(<code key={key}>{tok.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={key} className="font-semibold">{renderInline(tok.slice(2, -2), key)}</strong>);
    else if (m[3]) out.push(<em key={key}>{renderInline(tok.slice(1, -1), key)}</em>);
    else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok);
      out.push(
        <a key={key} href={link?.[2]} target="_blank" rel="noreferrer noopener" className="text-fg-accent underline underline-offset-2">
          {link?.[1]}
        </a>,
      );
    }
    last = idx + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const HEADING_CLASS: Record<number, string> = { 1: 'text-base font-semibold', 2: 'text-[15px] font-semibold', 3: 'text-sm font-semibold', 4: 'text-sm font-medium' };

/** Minimal, dependency-free markdown for chat messages (no raw HTML is ever injected). */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="chat-prose break-words text-sm leading-relaxed text-fg">
      {parseBlocks(text).map((b, i) => {
        switch (b.t) {
          case 'p':
            return (
              <p key={i} className="whitespace-pre-line">
                {renderInline(b.text, `p${i}`)}
              </p>
            );
          case 'h':
            return (
              <p key={i} className={HEADING_CLASS[b.level]}>
                {renderInline(b.text, `h${i}`)}
              </p>
            );
          case 'ul':
          case 'ol': {
            const Tag = b.t;
            return (
              <Tag key={i}>
                {b.items.map((it, j) => (
                  <li key={j}>{renderInline(it, `l${i}-${j}`)}</li>
                ))}
              </Tag>
            );
          }
          case 'code':
            return (
              <pre key={i} className="overflow-x-auto rounded-lg border border-line bg-well p-3 font-mono text-xs leading-5">
                <code>{b.text}</code>
              </pre>
            );
        }
      })}
    </div>
  );
}

export const MarkdownFragment = Fragment;
