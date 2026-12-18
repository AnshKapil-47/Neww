import { describe, expect, it } from 'vitest';
import { extractAttributes, parseChatEvents } from '../src/llm/parser.js';

describe('parseChatEvents (table tests)', () => {
  const cases: { name: string; input: string; expected: Partial<ReturnType<typeof parseChatEvents>[number]>[] }[] = [
    { name: 'empty string', input: '', expected: [] },
    { name: 'plain text without tags', input: 'hello world', expected: [] },
    {
      name: 'single message, content trimmed',
      input: '<message>\n  Planning the files.\n</message>',
      expected: [{ type: 'MESSAGE', status: 'CONFIRMED', content: 'Planning the files.', sequenceOrder: 1, filePath: null }],
    },
    {
      name: 'file edit is PENDING and carries the path',
      input: '<file path="src/App.tsx">\nexport default 1;\n</file>',
      expected: [{ type: 'FILE_EDIT', status: 'PENDING', filePath: 'src/App.tsx', content: 'export default 1;', sequenceOrder: 1 }],
    },
    {
      name: 'tool log keeps the raw args attribute as metadata',
      input: '<tool args="src/a.ts,src/b.ts">Reading files</tool>',
      expected: [{ type: 'TOOL_LOG', status: 'CONFIRMED', metadata: 'src/a.ts,src/b.ts', content: 'Reading files' }],
    },
    {
      name: 'mixed, order is the order of appearance',
      input: '<tool args="a">t</tool>text<message>m</message><file path="x.ts">c</file><message>done</message>',
      expected: [
        { type: 'TOOL_LOG', sequenceOrder: 1 },
        { type: 'MESSAGE', sequenceOrder: 2 },
        { type: 'FILE_EDIT', sequenceOrder: 3, filePath: 'x.ts' },
        { type: 'MESSAGE', sequenceOrder: 4 },
      ],
    },
    {
      name: 'tags are case-insensitive and the closing tag must match the opening one',
      input: '<MESSAGE>upper</Message><file path="a">x</message>',
      expected: [{ type: 'MESSAGE', content: 'upper' }],
    },
    {
      name: 'file without path attribute gets null path',
      input: '<file>orphan</file>',
      expected: [{ type: 'FILE_EDIT', filePath: null, content: 'orphan' }],
    },
    {
      name: 'multi-line file content with angle brackets inside (JSX) is kept intact',
      input: '<file path="src/A.tsx">\nconst a = <div className="x">hi</div>;\n</file>',
      expected: [{ type: 'FILE_EDIT', content: 'const a = <div className="x">hi</div>;' }],
    },
    {
      name: 'unclosed tag produces nothing',
      input: '<file path="src/A.tsx">const a = 1;',
      expected: [],
    },
    {
      name: 'lazy match: two files give two events',
      input: '<file path="a.ts">1</file>\n<file path="b.ts">2</file>',
      expected: [
        { filePath: 'a.ts', content: '1', sequenceOrder: 1 },
        { filePath: 'b.ts', content: '2', sequenceOrder: 2 },
      ],
    },
    {
      name: 'empty attribute value is ignored ([^"]+ needs one char)',
      input: '<file path="">x</file>',
      expected: [{ filePath: null }],
    },
  ];

  for (const c of cases) {
    it(c.name, () => {
      const events = parseChatEvents(c.input);
      expect(events).toHaveLength(c.expected.length);
      c.expected.forEach((exp, i) => expect(events[i]).toMatchObject(exp));
    });
  }
});

describe('extractAttributes', () => {
  it.each([
    [undefined, []],
    ['', []],
    [' path="a/b.ts"', [['path', 'a/b.ts']]],
    [' args="x,y" path="z"', [['args', 'x,y'], ['path', 'z']]],
    [' path="first" path="second"', [['path', 'second']]],
    [' other="1"', []],
  ] as const)('%j', (input, expected) => {
    expect([...extractAttributes(input as string | undefined)]).toEqual(expected);
  });
});
