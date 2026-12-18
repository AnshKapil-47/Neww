import type { Content, GenerateContentResponse } from '@google/genai';
import {
  ChatEventStatus,
  buildApp,
  signAccessToken,
  UpstreamError,
  type EventPublisher,
  type PlanDto,
  type ProjectPermissionName,
} from '@lovable/common';
import type { AccountPlanApi, WorkspaceApi } from '../src/clients/workspace-client.js';
import type { ModelStreamer, TurnRequest } from '../src/llm/model.js';
import type { ChatMessageRecord, ChatRepository, SaveTurnInput, UsageRepository } from '../src/repositories/types.js';
import { intelligenceRoutes } from '../src/routes/index.js';
import { ChatService } from '../src/services/chat-service.js';
import { AiGenerationService } from '../src/services/generation-service.js';
import { UsageService } from '../src/services/usage-service.js';

export const JWT_SECRET = 'i'.repeat(40);
export const silentLog = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} };

// ---- model fakes -----------------------------------------------------------------------------
export type Chunk = {
  text?: string;
  thought?: boolean;
  call?: { name: string; args: unknown };
  usage?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number; thoughtsTokenCount?: number };
};
const toResponse = (c: Chunk) =>
  ({
    candidates: [
      {
        content: {
          role: 'model',
          parts: [
            ...(c.text !== undefined ? [{ text: c.text, ...(c.thought ? { thought: true } : {}) }] : []),
            ...(c.call ? [{ functionCall: c.call, thoughtSignature: 'sig' }] : []),
          ],
        },
      },
    ],
    ...(c.usage ? { usageMetadata: c.usage } : {}),
  }) as unknown as GenerateContentResponse;

/** One script entry per model call; a function entry may throw to simulate API errors mid-stream. */
export class FakeModel implements ModelStreamer {
  requests: { req: TurnRequest; contents: Content[] }[] = [];
  constructor(public script: (Chunk[] | (() => AsyncIterable<Chunk>))[] = []) {}
  async streamTurn(req: TurnRequest): Promise<AsyncIterable<GenerateContentResponse>> {
    this.requests.push({ req, contents: structuredClone(req.contents) });
    const entry = this.script[this.requests.length - 1] ?? [{ text: '' }];
    const source = typeof entry === 'function' ? entry() : (async function* () { yield* entry; })();
    return (async function* () {
      for await (const c of source) yield toResponse(c);
    })();
  }
}

// ---- repository fakes ------------------------------------------------------------------------
export class FakeChats implements ChatRepository {
  sessions = new Set<string>();
  turns: SaveTurnInput[] = [];
  statuses = new Map<string, string>();
  log: string[] = [];
  nextId = 1;
  messages: ChatMessageRecord[] = [];
  failSave = false;

  async ensureSession(projectId: number, userId: number) {
    this.sessions.add(`${projectId}:${userId}`);
    this.log.push('ensureSession');
  }
  async saveTurn(input: SaveTurnInput) {
    if (this.failSave) throw new Error('db down');
    this.log.push('saveTurn');
    this.turns.push(input);
    for (const e of input.events) if (e.sagaId) this.statuses.set(e.sagaId, e.status);
    const now = new Date(Date.UTC(2026, 0, 1, 0, 0, this.nextId));
    this.messages.push({ id: this.nextId++, role: 'USER', content: input.userContent, tokensUsed: input.userTokens, createdAt: now, events: [] });
    this.messages.push({
      id: this.nextId++,
      role: 'ASSISTANT',
      content: input.assistantContent,
      tokensUsed: input.assistantTokens,
      createdAt: now,
      events: input.events.map((e) => ({ id: this.nextId++, type: e.type, sequenceOrder: e.sequenceOrder, content: e.content, filePath: e.filePath, metadata: e.metadata })),
    });
  }
  async history(projectId: number, userId: number) {
    return this.sessions.has(`${projectId}:${userId}`) || this.turns.some((t) => t.projectId === projectId && t.userId === userId)
      ? this.messages
      : [];
  }
  async settleSaga(sagaId: string, to: ChatEventStatus) {
    const cur = this.statuses.get(sagaId);
    if (cur === undefined) return 'unknown' as const;
    if (cur !== ChatEventStatus.PENDING) return 'already-handled' as const;
    this.statuses.set(sagaId, to);
    return 'updated' as const;
  }
}

export class FakeUsage implements UsageRepository {
  tokens = new Map<string, number>();
  async addTokens(userId: number, date: string, tokens: number) {
    const k = `${userId}:${date}`;
    this.tokens.set(k, (this.tokens.get(k) ?? 0) + tokens);
  }
  async getTokens(userId: number, date: string) {
    return this.tokens.get(`${userId}:${date}`) ?? 0;
  }
}

export class FakePublisher implements EventPublisher {
  sent: { topic: string; key: string | null; value: unknown }[] = [];
  fail = false;
  constructor(private readonly order?: string[]) {}
  async publish(topic: string, key: string | null, value: unknown) {
    if (this.fail) throw new Error('kafka down');
    this.order?.push('publish');
    this.sent.push({ topic, key, value });
  }
}

export class FakeWorkspace implements WorkspaceApi {
  tree = ['src/App.tsx', 'src/main.tsx'];
  files: Record<string, string> = { 'src/App.tsx': 'export default function App() {}' };
  allowed = true;
  permissionError: Error | undefined;
  reads: string[] = [];
  permissionCalls: { projectId: number; permission: ProjectPermissionName; authorization: string | undefined }[] = [];
  async getFileTree() {
    return this.tree;
  }
  async getFileContent(_projectId: number, path: string) {
    this.reads.push(path);
    const c = this.files[path];
    if (c === undefined) throw new UpstreamError(404, path, '');
    return c;
  }
  async checkPermission(projectId: number, permission: ProjectPermissionName, ctx: { authorization?: string | undefined }) {
    this.permissionCalls.push({ projectId, permission, authorization: ctx.authorization });
    if (this.permissionError) throw this.permissionError;
    return this.allowed;
  }
}

export class FakeAccount implements AccountPlanApi {
  plan: PlanDto = { id: 1, name: 'FREE', maxProjects: 1, maxTokensPerDay: 100, unlimitedAi: false, price: null };
  async getCurrentPlan() {
    return this.plan;
  }
}

export async function makeHarness(opts: { enforce?: boolean; script?: FakeModel['script']; maxToolTurns?: number } = {}) {
  const order: string[] = [];
  const model = new FakeModel(opts.script ?? []);
  const chats = new FakeChats();
  chats.log = order;
  const usageRepo = new FakeUsage();
  const publisher = new FakePublisher(order);
  const workspace = new FakeWorkspace();
  const account = new FakeAccount();
  const usage = new UsageService(usageRepo, account, { enforce: opts.enforce ?? false, timeZone: 'UTC' }, () => new Date('2026-03-04T10:00:00Z'));
  let t = 1_000_000;
  const generation = new AiGenerationService({
    model,
    workspace,
    chats,
    usage,
    publisher,
    settings: { maxToolTurns: opts.maxToolTurns ?? 8 },
    log: silentLog,
    now: () => (t += 1500),
  });
  const app = await buildApp({
    serviceName: 'intelligence-service',
    contextPath: '/intelligence',
    jwtSecret: JWT_SECRET,
    logLevel: 'silent',
    routes: intelligenceRoutes({ generation, chats: new ChatService(chats), workspace }),
  });
  return { app, model, chats, usageRepo, publisher, workspace, account, order, generation };
}

export async function as(userId: number) {
  const token = await signAccessToken({ userId, username: `u${userId}@example.com`, name: `User ${userId}` }, JWT_SECRET);
  return { authorization: `Bearer ${token}` };
}
