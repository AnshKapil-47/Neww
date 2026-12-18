import { describe, expect, it } from 'vitest';
import { SagaResponseHandler } from '../src/consumers/saga-response-handler.js';
import { UsageService, localDate } from '../src/services/usage-service.js';
import { FakeAccount, FakeChats, FakeUsage, silentLog } from './helpers.js';

describe('SagaResponseHandler', () => {
  const setup = () => {
    const chats = new FakeChats();
    chats.statuses.set('s1', 'PENDING');
    return { chats, handler: new SagaResponseHandler(chats, silentLog) };
  };
  const ev = (sagaId: string, success: boolean) => ({ sagaId, success, errorMessage: success ? null : 'bucket down', projectId: 1 });

  it('success => CONFIRMED', async () => {
    const { chats, handler } = setup();
    await handler.handle(ev('s1', true));
    expect(chats.statuses.get('s1')).toBe('CONFIRMED');
  });
  it('failure => FAILED (Java only logged and left it PENDING)', async () => {
    const { chats, handler } = setup();
    await handler.handle(ev('s1', false));
    expect(chats.statuses.get('s1')).toBe('FAILED');
  });
  it('is idempotent: a second, different response does not flip a settled event', async () => {
    const { chats, handler } = setup();
    await handler.handle(ev('s1', true));
    await handler.handle(ev('s1', false));
    expect(chats.statuses.get('s1')).toBe('CONFIRMED');
  });
  it('unknown saga ids are ignored', async () => {
    const { chats, handler } = setup();
    await handler.handle(ev('nope', true));
    expect([...chats.statuses]).toEqual([['s1', 'PENDING']]);
  });
});

describe('UsageService', () => {
  const clock = () => new Date('2026-03-04T23:30:00Z');
  it('localDate honours the configured zone', () => {
    expect(localDate(clock(), 'UTC')).toBe('2026-03-04');
    expect(localDate(clock(), 'Asia/Kolkata')).toBe('2026-03-05');
  });
  it('accumulates per user per day; zero tokens are not recorded', async () => {
    const repo = new FakeUsage();
    const s = new UsageService(repo, new FakeAccount(), { enforce: false, timeZone: 'UTC' }, clock);
    await s.recordTokenUsage(1, 10);
    await s.recordTokenUsage(1, 5);
    await s.recordTokenUsage(2, 0);
    expect([...repo.tokens]).toEqual([['1:2026-03-04', 15]]);
  });
  it('a plan without maxTokensPerDay never blocks (Java threw NPE)', async () => {
    const account = new FakeAccount();
    account.plan = { ...account.plan, maxTokensPerDay: null };
    const s = new UsageService(new FakeUsage(), account, { enforce: true, timeZone: 'UTC' }, clock);
    await expect(s.checkDailyTokensUsage(1, {})).resolves.toBeUndefined();
  });
});
