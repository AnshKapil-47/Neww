import { beforeEach, describe, expect, it } from 'vitest';
import { UpstreamError } from '@lovable/common';
import { as, makeHarness } from './helpers.js';

type H = Awaited<ReturnType<typeof makeHarness>>;
let h: H;

const stream = async (h: H, body: unknown, userId = 3) =>
  h.app.inject({ method: 'POST', url: '/intelligence/chat/stream', headers: await as(userId), payload: body as object });

describe('POST /chat/stream', () => {
  beforeEach(async () => {
    h = await makeHarness({
      script: [[{ text: '<message>Hel' }, { text: 'lo "world"\n</message><file path="src/a.ts">A</file>', usage: { promptTokenCount: 5, totalTokenCount: 9 } }]],
    });
  });

  it('streams Spring-style SSE frames (`data:{...}` with no space, blank line) and persists the turn', async () => {
    const res = await stream(h, { message: 'hi', projectId: 7 });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body).toBe(
      'data:{"text":"<message>Hel"}\n\n' + 'data:{"text":"lo \\"world\\"\\n</message><file path=\\"src/a.ts\\">A</file>"}\n\n',
    );
    expect(h.workspace.permissionCalls).toEqual([{ projectId: 7, permission: 'EDIT', authorization: expect.stringMatching(/^Bearer /) }]);
    expect(h.chats.turns).toHaveLength(1);
    expect(h.publisher.sent).toHaveLength(1);
  });

  it('401 without a token, ApiError JSON', async () => {
    const res = await h.app.inject({ method: 'POST', url: '/intelligence/chat/stream', payload: { message: 'hi', projectId: 7 } });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ status: 'UNAUTHORIZED' });
  });

  it('403 when the user cannot edit the project; the model is never called', async () => {
    h.workspace.allowed = false;
    const res = await stream(h, { message: 'hi', projectId: 7 });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ status: 'FORBIDDEN' });
    expect(h.model.requests).toHaveLength(0);
  });

  it('workspace 401 => 401 (expired token); other workspace failures => 403', async () => {
    h.workspace.permissionError = new UpstreamError(401, '/x', '');
    expect((await stream(h, { message: 'hi', projectId: 7 })).statusCode).toBe(401);
    h.workspace.permissionError = new UpstreamError(500, '/x', '');
    expect((await stream(h, { message: 'hi', projectId: 7 })).statusCode).toBe(403);
  });

  it('400 on blank message / bad projectId (validation added over Java)', async () => {
    const a = await stream(h, { message: '   ', projectId: 7 });
    expect(a.statusCode).toBe(400);
    expect(a.json()).toMatchObject({ status: 'BAD_REQUEST', message: 'Input Validation Failed' });
    expect((await stream(h, { message: 'hi' })).statusCode).toBe(400);
  });

  it('model failure mid-stream: error frame in the same shape, stream closed, nothing saved', async () => {
    h.model.script = [
      () =>
        (async function* () {
          yield { text: 'partial' };
          throw new Error('boom');
        })(),
    ];
    const res = await stream(h, { message: 'hi', projectId: 7 });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('data:{"text":"partial"}\n\n' + 'data:{"text":"Error: the AI request failed. Please try again."}\n\n');
    expect(h.chats.turns).toHaveLength(0);
    expect(h.publisher.sent).toHaveLength(0);
  });

  it('finalize failure does not break the already-completed stream', async () => {
    h.chats.failSave = true;
    const res = await stream(h, { message: 'hi', projectId: 7 });
    expect(res.statusCode).toBe(200);
    expect(res.body.startsWith('data:{"text":"<message>Hel"}')).toBe(true);
  });

  it('ENFORCE_TOKEN_LIMITS: 429 "Daily limit reached, Upgrade now" once the plan limit is used up', async () => {
    h = await makeHarness({ enforce: true, script: [[{ text: 'x' }]] });
    h.usageRepo.tokens.set('3:2026-03-04', 100); // plan limit is 100
    const res = await stream(h, { message: 'hi', projectId: 7 });
    expect(res.statusCode).toBe(429);
    expect(res.json()).toMatchObject({ status: 'TOO_MANY_REQUESTS', message: 'Daily limit reached, Upgrade now' });
    expect(h.model.requests).toHaveLength(0);
  });

  it('ENFORCE_TOKEN_LIMITS: under the limit and unlimited plans pass', async () => {
    h = await makeHarness({ enforce: true, script: [[{ text: 'x' }], [{ text: 'y' }]] });
    h.usageRepo.tokens.set('3:2026-03-04', 99);
    expect((await stream(h, { message: 'hi', projectId: 7 })).statusCode).toBe(200);
    h.usageRepo.tokens.set('3:2026-03-04', 5000);
    h.account.plan = { ...h.account.plan, unlimitedAi: true };
    expect((await stream(h, { message: 'hi', projectId: 7 })).statusCode).toBe(200);
  });

  it('limits are not checked when the flag is off (Java had the check commented out)', async () => {
    h.usageRepo.tokens.set('3:2026-03-04', 10_000_000);
    expect((await stream(h, { message: 'hi', projectId: 7 })).statusCode).toBe(200);
  });
});

describe('GET /chat/projects/:projectId', () => {
  beforeEach(async () => {
    h = await makeHarness({ script: [[{ text: '<message>Plan</message><file path="a.ts">A</file>', usage: { promptTokenCount: 4, totalTokenCount: 10 } }]] });
  });

  it('returns [] when the user has no session for the project (Java: lazy reference + empty query)', async () => {
    const res = await h.app.inject({ method: 'GET', url: '/intelligence/chat/projects/7', headers: await as(3) });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });

  it('returns the ChatResponse shape: USER then ASSISTANT with ordered events, nulls included', async () => {
    await stream(h, { message: 'hello', projectId: 7 });
    const res = await h.app.inject({ method: 'GET', url: '/intelligence/chat/projects/7', headers: await as(3) });
    const body = res.json();
    expect(body).toHaveLength(2);
    expect(body[0]).toEqual({ id: 1, role: 'USER', events: [], content: 'hello', tokensUsed: 4, createdAt: expect.stringMatching(/Z$/) });
    expect(body[1]).toMatchObject({ role: 'ASSISTANT', content: 'Plan', tokensUsed: 6 });
    expect(body[1].events.map((e: { type: string; sequenceOrder: number }) => [e.sequenceOrder, e.type])).toEqual([
      [0, 'THOUGHT'],
      [1, 'MESSAGE'],
      [2, 'FILE_EDIT'],
    ]);
    expect(body[1].events[2]).toEqual({ id: expect.any(Number), type: 'FILE_EDIT', sequenceOrder: 2, content: 'A', filePath: 'a.ts', metadata: null });
  });

  it('401 without a token', async () => {
    expect((await h.app.inject({ method: 'GET', url: '/intelligence/chat/projects/7' })).statusCode).toBe(401);
  });
});
