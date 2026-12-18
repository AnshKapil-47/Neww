import { randomUUID } from 'node:crypto';
import type { Content, GenerateContentResponse, Part } from '@google/genai';
import {
  ChatEventStatus,
  ChatEventType,
  KafkaTopics,
  type CallContext,
  type EventPublisher,
  type FileStoreRequestEvent,
} from '@lovable/common';
import type { WorkspaceApi } from '../clients/workspace-client.js';
import { codeGenerationSystemPrompt } from '../llm/prompt.js';
import type { ModelStreamer } from '../llm/model.js';
import { parseChatEvents } from '../llm/parser.js';
import { readFiles } from '../llm/tools.js';
import type { ChatRepository, NewChatEvent } from '../repositories/types.js';
import type { UsageService } from './usage-service.js';

type Logger = {
  info(o: object, m: string): void;
  warn(o: object, m: string): void;
  error(o: object, m: string): void;
};

export interface GenerationSettings {
  maxToolTurns: number;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface GenerationResult {
  fullText: string;
  /** whole seconds from request start to the first non-empty chunk (the "Thought for Ns" figure) */
  thoughtSeconds: number;
  /** null when the model reported no usage */
  usage: TokenUsage | null;
}

export interface StartArgs {
  userMessage: string;
  projectId: number;
  userId: number;
  ctx: CallContext;
}

/** Port of the FILE_TREE advisor: `\n\n ---- FILE_TREE ----\n` + `List<FileNode>.toString()` (FileNode#toString = path). */
export function fileTreeContext(paths: string[]): string {
  return `\n\n ---- FILE_TREE ----\n[${paths.join(', ')}]`;
}

/**
 * Port of AiGenerationServiceImpl. `start` does everything that can fail with a normal JSON error
 * (limits, session, file tree); the returned Generation then streams and finalizes.
 */
export class AiGenerationService {
  constructor(
    private readonly deps: {
      model: ModelStreamer;
      workspace: WorkspaceApi;
      chats: ChatRepository;
      usage: UsageService;
      publisher: EventPublisher;
      settings: GenerationSettings;
      log: Logger;
      now?: () => number;
    },
  ) {}

  async start(args: StartArgs): Promise<Generation> {
    const now = this.deps.now ?? Date.now;
    const startedAt = now();
    await this.deps.usage.checkDailyTokensUsage(args.userId, args.ctx);
    await this.deps.chats.ensureSession(args.projectId, args.userId);
    const tree = await this.deps.workspace.getFileTree(args.projectId, args.ctx);
    const systemInstruction = codeGenerationSystemPrompt(new Date(startedAt)) + fileTreeContext(tree);
    return new Generation({ ...this.deps, now }, args, systemInstruction, startedAt);
  }
}

export class Generation {
  constructor(
    private readonly deps: {
      model: ModelStreamer;
      workspace: WorkspaceApi;
      chats: ChatRepository;
      usage: UsageService;
      publisher: EventPublisher;
      settings: GenerationSettings;
      log: Logger;
      now: () => number;
    },
    private readonly args: StartArgs,
    private readonly systemInstruction: string,
    private readonly startedAt: number,
  ) {}

  /**
   * Streams the answer, running the `read_files` tool loop (max `maxToolTurns` model calls; the last
   * one is made without tools so the model has to answer). `onText` receives every non-empty text chunk.
   * Throws if the model call fails or `signal` aborts.
   */
  async run(onText: (text: string) => void, signal: AbortSignal): Promise<GenerationResult> {
    const { model, workspace, log, settings, now } = this.deps;
    const { projectId, ctx } = this.args;
    const contents: Content[] = [{ role: 'user', parts: [{ text: this.args.userMessage }] }];
    let full = '';
    let firstTextAt = 0;
    let usage: TokenUsage | null = null;

    for (let turn = 1; turn <= settings.maxToolTurns; turn++) {
      const stream = await model.streamTurn({
        systemInstruction: this.systemInstruction,
        contents,
        allowTools: turn < settings.maxToolTurns,
        signal,
      });

      const modelParts: Part[] = [];
      let pendingUsage: GenerateContentResponse['usageMetadata'];
      const calls: { name: string; args: unknown; id?: string | undefined }[] = [];

      for await (const chunk of stream as AsyncIterable<GenerateContentResponse>) {
        signal.throwIfAborted();
        const meta = chunk.usageMetadata;
        if (meta) {
          // usageMetadata is cumulative within one call: remember the latest, add it up after the call.
          pendingUsage = meta;
        }
        for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
          if (part.functionCall?.name) {
            calls.push({ name: part.functionCall.name, args: part.functionCall.args, id: part.functionCall.id });
            modelParts.push(part);
          } else if (typeof part.text === 'string') {
            if (!part.thought && part.text.length > 0) {
              if (firstTextAt === 0) firstTextAt = now();
              full += part.text;
              onText(part.text);
            }
            modelParts.push(part); // keeps thought signatures for the next turn
          } else {
            modelParts.push(part);
          }
        }
      }

      if (pendingUsage) {
        usage = addUsage(usage, pendingUsage);
        pendingUsage = undefined;
      }
      if (calls.length === 0) break;

      contents.push({ role: 'model', parts: modelParts });
      const responses: Part[] = [];
      for (const call of calls) {
        let output: string[];
        if (call.name === 'read_files') output = await readFiles(call.args, projectId, workspace, ctx, log);
        else output = [`ERROR: unknown tool ${call.name}`];
        responses.push({
          functionResponse: { name: call.name, response: { output }, ...(call.id ? { id: call.id } : {}) },
        });
      }
      contents.push({ role: 'user', parts: responses });
    }

    // Java: (endTime - startTime) / 1000 with endTime = 0 when nothing arrived (a huge negative number).
    const thoughtSeconds = Math.floor(((firstTextAt === 0 ? now() : firstTextAt) - this.startedAt) / 1000);
    return { fullText: full, thoughtSeconds: Math.max(0, thoughtSeconds), usage };

  }

  /**
   * Port of finalizeChats. Order matters (fixes a Java race): persist everything FIRST (one transaction,
   * events PENDING with their sagaIds), publish the Kafka file-store requests AFTER, so a fast
   * file-store-responses message can always find its event.
   */
  async finalize(result: GenerationResult): Promise<void> {
    const { chats, usage: usageService, publisher, log } = this.deps;
    const { projectId, userId, userMessage } = this.args;
    const usage = result.usage;

    if (usage) {
      await usageService.recordTokenUsage(userId, usage.totalTokens).catch((err) => log.error({ err }, 'could not record token usage'));
    }

    const parsed = parseChatEvents(result.fullText);
    const events: NewChatEvent[] = [
      {
        type: ChatEventType.THOUGHT,
        status: ChatEventStatus.CONFIRMED,
        sequenceOrder: 0,
        content: `Thought for ${result.thoughtSeconds}s`,
        filePath: null,
        metadata: null,
        sagaId: null,
      },
    ];
    const requests: FileStoreRequestEvent[] = [];
    for (const p of parsed) {
      let sagaId: string | null = null;
      let status = p.status;
      if (p.type === ChatEventType.FILE_EDIT) {
        if (p.filePath) {
          sagaId = randomUUID();
          requests.push({ projectId, sagaId, filePath: p.filePath, content: p.content, userId });
        } else {
          // Java published a request with a null path. A file without a path cannot be stored.
          status = ChatEventStatus.FAILED;
          log.warn({ projectId }, '<file> tag without path attribute, not stored');
        }
      }
      events.push({ ...p, status, sagaId });
    }

    // Java stored the placeholder "Assistant Message here..."; we store the real MESSAGE text.
    const messageTexts = parsed.filter((e) => e.type === ChatEventType.MESSAGE).map((e) => e.content);
    const assistantContent = messageTexts.length > 0 ? messageTexts.join('\n\n') : result.fullText.trim();

    await chats.saveTurn({
      projectId,
      userId,
      userContent: userMessage,
      userTokens: usage?.promptTokens ?? 0,
      assistantContent,
      assistantTokens: usage?.completionTokens ?? 0,
      events,
    });

    for (const request of requests) {
      try {
        await publisher.publish(KafkaTopics.FILE_STORAGE_REQUEST, `project-${projectId}`, request);
        log.info({ filePath: request.filePath, sagaId: request.sagaId }, 'storage request event sent');
      } catch (err) {
        log.error({ err, sagaId: request.sagaId }, 'could not publish file-store request');
        await chats.settleSaga(request.sagaId, ChatEventStatus.FAILED).catch(() => undefined);
      }
    }
  }
}

function addUsage(acc: TokenUsage | null, m: NonNullable<GenerateContentResponse['usageMetadata']>): TokenUsage {
  const prompt = m.promptTokenCount ?? 0;
  const total = m.totalTokenCount ?? prompt + (m.candidatesTokenCount ?? 0) + (m.thoughtsTokenCount ?? 0);
  return {
    promptTokens: (acc?.promptTokens ?? 0) + prompt,
    completionTokens: (acc?.completionTokens ?? 0) + Math.max(0, total - prompt),
    totalTokens: (acc?.totalTokens ?? 0) + total,
  };
}
