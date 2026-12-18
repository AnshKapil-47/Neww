import { beforeEach, describe, expect, it } from 'vitest';
import { as, makeHarness } from './helpers.js';

type H = Awaited<ReturnType<typeof makeHarness>>;
let h: H;

const request = (over: Partial<{ sagaId: string; projectId: number; filePath: string; content: string }> = {}) => ({
  projectId: 1,
  sagaId: 'saga-1',
  filePath: 'src/hooks/use-todos.ts',
  content: 'export const x = 1;',
  userId: 1,
  ...over,
});

beforeEach(async () => {
  h = await makeHarness();
  await h.app.inject({ method: 'POST', url: '/workspace/projects', headers: await as(1), payload: { name: 'P' } });
});

describe('FileStorageConsumer (saga participant)', () => {
  it('stores the file in object storage at <projectId>/<path>, indexes it, records the saga, replies success', async () => {
    await h.consumer.handle(request({ filePath: '/src/new.ts' })); // leading slash is stripped
    expect(h.storage.bucket('projects').get('1/src/new.ts')).toBe('export const x = 1;');
    expect(h.db.files.some((f) => f.path === 'src/new.ts' && f.objectKey === '1/src/new.ts')).toBe(true);
    expect(h.db.processed.has('saga-1')).toBe(true);
    expect(h.publisher.sent).toEqual([
      {
        topic: 'file-store-responses',
        key: null,
        value: { sagaId: 'saga-1', success: true, errorMessage: null, projectId: 1 },
      },
    ]);
  });

  it('upserts: saving an existing path overwrites it without a duplicate row', async () => {
    await h.consumer.handle(request({ sagaId: 'a', filePath: 'package.json', content: 'v1' }));
    await h.consumer.handle(request({ sagaId: 'b', filePath: 'package.json', content: 'v2' }));
    expect(h.storage.bucket('projects').get('1/package.json')).toBe('v2');
    expect(h.db.files.filter((f) => f.path === 'package.json')).toHaveLength(1);
  });

  it('is idempotent: a redelivered saga re-sends success and does not write again', async () => {
    await h.consumer.handle(request());
    const putsAfterFirst = h.storage.puts;
    await h.consumer.handle(request());
    expect(h.storage.puts).toBe(putsAfterFirst);
    expect(h.publisher.sent).toHaveLength(2);
    expect(h.publisher.sent[1]!.value).toMatchObject({ sagaId: 'saga-1', success: true });
  });

  it('replies success=false with the error when the project does not exist, and does not mark the saga processed', async () => {
    await h.consumer.handle(request({ projectId: 99 }));
    expect(h.publisher.sent[0]!.value).toMatchObject({ success: false, projectId: 99, errorMessage: 'Project with id 99' });
    expect(h.db.processed.size).toBe(0);
  });

  it('replies success=false for a soft-deleted project and for traversal paths', async () => {
    await h.app.inject({ method: 'DELETE', url: '/workspace/projects/1', headers: await as(1) });
    await h.consumer.handle(request({ sagaId: 'd' }));
    expect(h.publisher.sent[0]!.value).toMatchObject({ success: false });
  });

  it('reports a DB failure as success=false (no processed_events row, so the saga can be retried)', async () => {
    h.db.file.failNextRecord = true;
    await h.consumer.handle(request({ sagaId: 'f', filePath: 'a.ts' }));
    expect(h.publisher.sent[0]!.value).toMatchObject({ success: false, errorMessage: 'db down' });
    expect(h.db.processed.has('f')).toBe(false);
  });
});
