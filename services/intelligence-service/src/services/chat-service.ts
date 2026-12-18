import type { ChatEventType, MessageRole } from '@lovable/common';
import type { ChatRepository } from '../repositories/types.js';

export interface ChatEventResponse {
  id: number;
  type: ChatEventType;
  sequenceOrder: number;
  content: string | null;
  filePath: string | null;
  metadata: string | null;
}

export interface ChatResponse {
  id: number;
  role: MessageRole;
  events: ChatEventResponse[];
  content: string | null;
  tokensUsed: number | null;
  createdAt: string;
}

/** Port of ChatServiceImpl.getProjectChatHistory (own messages only; [] when there is no session yet). */
export class ChatService {
  constructor(private readonly repo: ChatRepository) {}

  async getProjectChatHistory(projectId: number, userId: number): Promise<ChatResponse[]> {
    const messages = await this.repo.history(projectId, userId);
    return messages.map((m) => ({
      id: m.id,
      role: m.role,
      events: m.events.map((e) => ({
        id: e.id,
        type: e.type,
        sequenceOrder: e.sequenceOrder,
        content: e.content,
        filePath: e.filePath,
        metadata: e.metadata,
      })),
      content: m.content,
      tokensUsed: m.tokensUsed,
      createdAt: m.createdAt.toISOString(),
    }));
  }
}
