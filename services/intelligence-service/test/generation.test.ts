import { describe, expect, it } from 'vitest';
import { codeGenerationSystemPrompt } from '../src/llm/prompt.js';
import { READ_FILES_DECLARATION } from '../src/llm/model.js';
import { fileTreeContext } from '../src/services/generation-service.js';
import { makeHarness } from './helpers.js';

const args = { userMessage: 'make a todo app', projectId: 7, userId: 3, ctx: { authorization: 'Bearer x' } };
const run = async (h: Awaited<ReturnType<typeof makeHarness>>, signal = new AbortController().signal) => {
  const g = await h.generation.start(args);
  const texts: string[] = [];
  const result = await g.run((t) => texts.push(t), signal);
  return { g, texts, result };
};

describe('system prompt', () => {
  it('is the Java prompt with a real timestamp instead of the literal LocalDateTime concatenation', () => {
    const p = codeGenerationSystemPrompt(new Date('2026-12-19T10:00:00Z'));
    expect(p).toContain('You are an elite React architect.');
    expect(p).toContain('Time now: 2026-12-19T10:00:00.000Z');
    expect(p).not.toContain('LocalDateTime');
    expect(p).toContain('Stack: React 18 + TypeScript + Vite 6 + Tailwind CSS 3 + shadcn/ui');
    expect(p).toContain('<file path="...">');
    expect(p.endsWith('\n')).toBe(true);
  });
  it('FILE_TREE context mirrors List<FileNode>.toString()', () => {
    expect(fileTreeContext(['a.ts', 'b/c.ts'])).toBe('\n\n ---- FILE_TREE ----\n[a.ts, b/c.ts]');
    expect(fileTreeContext([])).toBe('\n\n ---- FILE_TREE ----\n[]');
  });
});

describe('read_files declaration', () => {
  it('keeps the Java tool name and descriptions verbatim', () => {
    expect(READ_FILES_DECLARATION.name).toBe('read_files');
    expect(READ_FILES_DECLARATION.description).toBe(
      'Read the content of files. Only input the file names present inside the FILE_TREE. DO NOT input any path which is not present under the FILE_TREE.',
    );
    expect(READ_FILES_DECLARATION.parametersJsonSchema.properties.paths.description).toBe("List of relative paths (e.g., ['src/App.tsx'])");
  });
});

describe('Generation.run (stream + manual tool loop)', () => {
  it('streams text chunks, appends the file tree to the system instruction, sums usage', async () => {
    const h = await makeHarness({
      script: [[{ text: '<message>Hi' }, { text: ' there</message>', usage: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 } }]],
    });
    const { texts, result } = await run(h);
    expect(texts).toEqual(['<message>Hi', ' there</message>']);
    expect(result.fullText).toBe('<message>Hi there</message>');
    expect(result.usage).toEqual({ promptTokens: 10, completionTokens: 5, totalTokens: 15 });
    const first = h.model.requests[0]!;
    expect(first.req.systemInstruction).toContain('You are an elite React architect.');
    expect(first.req.systemInstruction.endsWith('\n\n ---- FILE_TREE ----\n[src/App.tsx, src/main.tsx]')).toBe(true);
    expect(first.contents).toEqual([{ role: 'user', parts: [{ text: 'make a todo app' }] }]);
    expect(first.req.allowTools).toBe(true);
  });

  it('executes read_files, feeds the result back (with the model turn incl. thought signature) and continues', async () => {
    const h = await makeHarness({
      script: [
        [{ text: '<tool args="src/App.tsx">reading</tool>', call: { name: 'read_files', args: { paths: ['/src/App.tsx', 'src/missing.ts'] } }, usage: { promptTokenCount: 100, totalTokenCount: 110 } }],
        [{ text: '<message>done</message>', usage: { promptTokenCount: 200, totalTokenCount: 230 } }],
      ],
    });
    const { texts, result } = await run(h);
    expect(texts).toEqual(['<tool args="src/App.tsx">reading</tool>', '<message>done</message>']);
    expect(h.workspace.reads).toEqual(['src/App.tsx', 'src/missing.ts']); // leading slash stripped
    expect(h.model.requests).toHaveLength(2);
    const second = h.model.requests[1]!.contents;
    expect(second).toHaveLength(3);
    expect(second[1]).toMatchObject({ role: 'model' });
    expect(JSON.stringify(second[1])).toContain('thoughtSignature');
    const fr = (second[2]!.parts![0] as { functionResponse: { name: string; response: { output: string[] } } }).functionResponse;
    expect(fr.name).toBe('read_files');
    expect(fr.response.output[0]).toBe('--- START OF FILE: src/App.tsx ---\nexport default function App() {}\n--- END OF FILE ---');
    expect(fr.response.output[1]).toContain('ERROR: could not read this file');
    expect(result.usage).toEqual({ promptTokens: 300, completionTokens: 40, totalTokens: 340 });
    expect(result.fullText).toBe('<tool args="src/App.tsx">reading</tool><message>done</message>');
  });

  it('stops after max turns; the last call is made without tools', async () => {
    const call = [{ call: { name: 'read_files', args: { paths: ['src/App.tsx'] } } }];
    const h = await makeHarness({ maxToolTurns: 3, script: [call, call, [{ text: 'final' }]] });
    await run(h);
    expect(h.model.requests.map((r) => r.req.allowTools)).toEqual([true, true, false]);
  });

  it('bounded: a model that keeps calling tools on the last turn cannot loop forever', async () => {
    const call = [{ call: { name: 'read_files', args: { paths: ['src/App.tsx'] } } }];
    const h = await makeHarness({ maxToolTurns: 2, script: [call, call, call, call] });
    await run(h);
    expect(h.model.requests).toHaveLength(2);
  });

  it('unknown tools and malformed args are reported to the model, not thrown', async () => {
    const h = await makeHarness({
      script: [[{ call: { name: 'rm_rf', args: {} } }, { call: { name: 'read_files', args: { paths: 'oops' } } }], [{ text: 'ok' }]],
    });
    await run(h);
    const parts = h.model.requests[1]!.contents[2]!.parts as { functionResponse: { response: { output: string[] } } }[];
    expect(parts[0]!.functionResponse.response.output[0]).toContain('unknown tool rm_rf');
    expect(parts[1]!.functionResponse.response.output[0]).toContain('non-empty list');
  });

  it('thought summaries are never streamed to the client', async () => {
    const h = await makeHarness({ script: [[{ text: 'secret reasoning', thought: true }, { text: 'answer' }]] });
    const { texts, result } = await run(h);
    expect(texts).toEqual(['answer']);
    expect(result.fullText).toBe('answer');
  });

  it('"Thought for Ns" = whole seconds from request start to the first non-empty chunk', async () => {
    const h = await makeHarness({ script: [[{ text: '' }, { text: 'x' }]] });
    const { result } = await run(h);
    expect(result.thoughtSeconds).toBe(Math.floor((result.thoughtSeconds * 1000) / 1000)); // integer, non-negative
    expect(result.thoughtSeconds).toBeGreaterThanOrEqual(0);
  });

  it('no output at all gives a non-negative duration (Java produced a huge negative number)', async () => {
    const h = await makeHarness({ script: [[{ text: '' }]] });
    const { result } = await run(h);
    expect(result.thoughtSeconds).toBeGreaterThanOrEqual(0);
    expect(result.usage).toBeNull();
  });

  it('abort stops the stream with an error', async () => {
    const ac = new AbortController();
    const h = await makeHarness({
      script: [
        () =>
          (async function* () {
            yield { text: 'a' };
            ac.abort();
            yield { text: 'b' };
          })(),
      ],
    });
    await expect(run(h, ac.signal)).rejects.toThrow();
  });
});

describe('Generation.finalize', () => {
  const text =
    '<tool args="src/App.tsx">r</tool><message>Plan</message><file path="src/a.ts">A</file><file path="src/b.ts">B</file><file>nopath</file><message>Done</message>';

  it('saves BEFORE publishing; THOUGHT first; FILE_EDIT PENDING with sagaId; real assistant text; usage recorded', async () => {
    const h = await makeHarness({ script: [[{ text, usage: { promptTokenCount: 40, candidatesTokenCount: 60, totalTokenCount: 100 } }]] });
    const { g, result } = await run(h);
    await g.finalize(result);

    expect(h.order.indexOf('saveTurn')).toBeLessThan(h.order.indexOf('publish'));
    const turn = h.chats.turns[0]!;
    expect(turn).toMatchObject({ projectId: 7, userId: 3, userContent: 'make a todo app', userTokens: 40, assistantTokens: 60 });
    expect(turn.assistantContent).toBe('Plan\n\nDone');
    expect(turn.events.map((e) => [e.sequenceOrder, e.type, e.status])).toEqual([
      [0, 'THOUGHT', 'CONFIRMED'],
      [1, 'TOOL_LOG', 'CONFIRMED'],
      [2, 'MESSAGE', 'CONFIRMED'],
      [3, 'FILE_EDIT', 'PENDING'],
      [4, 'FILE_EDIT', 'PENDING'],
      [5, 'FILE_EDIT', 'FAILED'], // <file> without path is never sent
      [6, 'MESSAGE', 'CONFIRMED'],
    ]);
    expect(turn.events[0]!.content).toMatch(/^Thought for \d+s$/);
    expect(turn.events[1]!.metadata).toBe('src/App.tsx');

    expect(h.publisher.sent).toHaveLength(2);
    const [first] = h.publisher.sent;
    expect(first).toMatchObject({
      topic: 'file-storage-request-event',
      key: 'project-7',
      value: { projectId: 7, filePath: 'src/a.ts', content: 'A', userId: 3 },
    });
    const sagaIds = turn.events.filter((e) => e.sagaId).map((e) => e.sagaId);
    expect(sagaIds).toHaveLength(2);
    expect(new Set(sagaIds).size).toBe(2);
    expect((first!.value as { sagaId: string }).sagaId).toBe(sagaIds[0]);
    expect([...h.usageRepo.tokens]).toEqual([['3:2026-03-04', 100]]);
  });

  it('no usage reported => tokens 0 and no usage row (Java threw NPE on usage.getPromptTokens())', async () => {
    const h = await makeHarness({ script: [[{ text: '<message>hi</message>' }]] });
    const { g, result } = await run(h);
    await g.finalize(result);
    expect(h.chats.turns[0]).toMatchObject({ userTokens: 0, assistantTokens: 0 });
    expect(h.usageRepo.tokens.size).toBe(0);
  });

  it('response without any tag: the raw text is the assistant content', async () => {
    const h = await makeHarness({ script: [[{ text: '  just words  ' }]] });
    const { g, result } = await run(h);
    await g.finalize(result);
    expect(h.chats.turns[0]!.assistantContent).toBe('just words');
    expect(h.chats.turns[0]!.events).toHaveLength(1);
  });

  it('DB failure => nothing is published', async () => {
    const h = await makeHarness({ script: [[{ text: '<file path="a.ts">x</file>' }]] });
    h.chats.failSave = true;
    const { g, result } = await run(h);
    await expect(g.finalize(result)).rejects.toThrow('db down');
    expect(h.publisher.sent).toHaveLength(0);
  });

  it('Kafka failure marks the saga FAILED instead of leaving it PENDING forever', async () => {
    const h = await makeHarness({ script: [[{ text: '<file path="a.ts">x</file>' }]] });
    h.publisher.fail = true;
    const { g, result } = await run(h);
    await g.finalize(result);
    expect([...h.chats.statuses.values()]).toEqual(['FAILED']);
  });
});
