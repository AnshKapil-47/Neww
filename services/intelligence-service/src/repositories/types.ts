import type { ChatEventStatus, ChatEventType, MessageRole } from '@lovable/common';

export interface NewChatEvent {
  type: ChatEventType;
  status: ChatEventStatus;
  sequenceOrder: number;
  content: string;
  filePath: string | null;
  metadata: string | null;
  sagaId: string | null;
}

export interface SaveTurnInput {
  projectId: number;
  userId: number;
  userContent: string;
  userTokens: number;
  assistantContent: string;
  assistantTokens: number;
  events: NewChatEvent[];
}

export interface ChatEventRecord {
  id: number;
  type: ChatEventType;
  sequenceOrder: number;
  content: string | null;
  filePath: string | null;
  metadata: string | null;
}

export interface ChatMessageRecord {
  id: number;
  role: MessageRole;
  content: string | null;
  tokensUsed: number | null;
  createdAt: Date;
  events: ChatEventRecord[];
}

export interface ChatRepository {
  /** Race-safe create-if-missing of the (projectId, userId) session. */
  ensureSession(projectId: number, userId: number): Promise<void>;
  /** USER message + ASSISTANT message + all events in ONE transaction. */
  saveTurn(input: SaveTurnInput): Promise<void>;
  history(projectId: number, userId: number): Promise<ChatMessageRecord[]>;
  /** Only moves PENDING -> to; returns false if the saga is unknown or already settled. */
  settleSaga(sagaId: string, to: ChatEventStatus): Promise<'updated' | 'already-handled' | 'unknown'>;
}

export interface UsageRepository {
  /** `date` = yyyy-mm-dd in the configured usage time zone. Atomic upsert + increment. */
  addTokens(userId: number, date: string, tokens: number): Promise<void>;
  getTokens(userId: number, date: string): Promise<number>;
}
