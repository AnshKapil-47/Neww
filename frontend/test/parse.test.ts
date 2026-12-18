import { describe, expect, it } from 'vitest';
import { parseStream, projectNameFromPrompt, segmentsFromEvents } from '../src/lib/parse';
import { parseSseFrames } from '../src/lib/stream';
import { decodeSession } from '../src/lib/auth';

describe('parseStream (same tag grammar as the backend parser)', () => {
  it('empty / no tags -> nothing', () => {
    expect(parseStream('')).toEqual([]);
    expect(parseStream('just words')).toEqual([]);
  });
  it('complete message, tool and file in order', () => {
    const s = parseStream('<tool args="a.ts, b.ts">r</tool><message>Plan</message>\n<file path="src/App.tsx">\nconst a = <div/>;\n</file>');
    expect(s).toEqual([
      { kind: 'tool', files: ['a.ts', 'b.ts'], content: 'r', done: true },
      { kind: 'message', content: 'Plan', done: true },
      { kind: 'file', path: 'src/App.tsx', content: 'const a = <div/>;', done: true },
    ]);
  });
  it('an unfinished tag is returned with done=false (live typing)', () => {
    expect(parseStream('<message>Hello wor')).toEqual([{ kind: 'message', content: 'Hello wor', done: false }]);
    const s = parseStream('<message>ok</message><file path="a.ts">const x');
    expect(s[1]).toEqual({ kind: 'file', path: 'a.ts', content: 'const x', done: false });
  });
  it('a half-written opening tag is not rendered yet', () => {
    expect(parseStream('<message>done</message><fi')).toHaveLength(1);
  });
  it('attributes other than path are tolerated (model emitted <message phase="start">)', () => {
    expect(parseStream('<message phase="start">hi</message>')[0]).toMatchObject({ kind: 'message', content: 'hi' });
  });
  it('the server error frame becomes an error segment', () => {
    expect(parseStream('Error: the AI request failed. Please try again.')).toEqual([{ kind: 'error', content: 'The AI request failed. Please try again.', done: true }]);
    expect(parseStream('<message>part</message>Error: the AI request failed. Please try again.').at(-1)).toMatchObject({ kind: 'error' });
  });
});

describe('segmentsFromEvents', () => {
  it('orders by sequenceOrder and maps every type', () => {
    const segs = segmentsFromEvents([
      { id: 3, type: 'FILE_EDIT', sequenceOrder: 2, content: 'x', filePath: 'a.ts', metadata: null },
      { id: 1, type: 'THOUGHT', sequenceOrder: 0, content: 'Thought for 3s', filePath: null, metadata: null },
      { id: 2, type: 'TOOL_LOG', sequenceOrder: 1, content: 'r', filePath: null, metadata: 'a.ts,b.ts' },
      { id: 4, type: 'MESSAGE', sequenceOrder: 3, content: null, filePath: null, metadata: null },
    ]);
    expect(segs.map((s) => s.kind)).toEqual(['thought', 'tool', 'file', 'message']);
    expect(segs[1]).toMatchObject({ files: ['a.ts', 'b.ts'] });
  });
});

describe('parseSseFrames', () => {
  it('parses Spring-style frames (no space after data:) and keeps an incomplete tail', () => {
    const [texts, rest] = parseSseFrames('data:{"text":"a\\nb"}\n\ndata: {"text":"c"}\n\ndata:{"text":"par');
    expect(texts).toEqual(['a\nb', 'c']);
    expect(rest).toBe('data:{"text":"par');
  });
  it('ignores malformed and empty frames, handles CRLF', () => {
    expect(parseSseFrames('data:oops\r\n\r\ndata:{"text":""}\r\n\r\ndata:{"text":"ok"}\r\n\r\n')[0]).toEqual(['ok']);
  });
});

describe('projectNameFromPrompt', () => {
  it('keeps short prompts, cuts long ones at a word boundary, never returns empty', () => {
    expect(projectNameFromPrompt('  A todo   app ')).toBe('A todo app');
    expect(projectNameFromPrompt('Build a personal finance dashboard with charts and budgets')).toBe('Build a personal finance dashboard with…');
    expect(projectNameFromPrompt('   ')).toBe('Untitled project');
  });
});

describe('decodeSession', () => {
  const jwt = (payload: object) => `h.${btoa(JSON.stringify(payload)).replace(/=/g, '')}.s`;
  it('reads username/name; rejects expired or malformed tokens', () => {
    expect(decodeSession(jwt({ sub: 'a@b.c', name: 'A', exp: Math.floor(Date.now() / 1000) + 60 }))).toMatchObject({ username: 'a@b.c', name: 'A' });
    expect(decodeSession(jwt({ sub: 'a@b.c', exp: 1 }))).toBeNull();
    expect(decodeSession('garbage')).toBeNull();
  });
});
