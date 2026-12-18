import { ChatEventStatus, type ChatEventType, type MessageRole } from '@lovable/common';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { ChatMessageRecord, ChatRepository, SaveTurnInput, UsageRepository } from './types.js';

const day = (yyyyMmDd: string) => new Date(`${yyyyMmDd}T00:00:00.000Z`);

export class PrismaChatRepository implements ChatRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async ensureSession(projectId: number, userId: number): Promise<void> {
    await this.prisma.chatSession.upsert({
      where: { projectId_userId: { projectId: BigInt(projectId), userId: BigInt(userId) } },
      create: { projectId: BigInt(projectId), userId: BigInt(userId) },
      update: {},
    });
  }

  async saveTurn(input: SaveTurnInput): Promise<void> {
    const projectId = BigInt(input.projectId);
    const userId = BigInt(input.userId);
    await this.prisma.$transaction(async (tx) => {
      await tx.chatMessage.create({
        data: { projectId, userId, role: 'USER', content: input.userContent, tokensUsed: input.userTokens },
      });
      await tx.chatMessage.create({
        data: {
          projectId,
          userId,
          role: 'ASSISTANT',
          content: input.assistantContent,
          tokensUsed: input.assistantTokens,
          events: {
            create: input.events.map((e) => ({
              type: e.type,
              status: e.status,
              sequenceOrder: e.sequenceOrder,
              content: e.content,
              filePath: e.filePath,
              metadata: e.metadata,
              sagaId: e.sagaId,
            })),
          },
        },
      });
      await tx.chatSession.update({ where: { projectId_userId: { projectId, userId } }, data: { updatedAt: new Date() } });
    });
  }

  async history(projectId: number, userId: number): Promise<ChatMessageRecord[]> {
    const rows = await this.prisma.chatMessage.findMany({
      where: { projectId: BigInt(projectId), userId: BigInt(userId) },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: { events: { orderBy: { sequenceOrder: 'asc' } } },
    });
    return rows.map((m) => ({
      id: Number(m.id),
      role: m.role as MessageRole,
      content: m.content,
      tokensUsed: m.tokensUsed,
      createdAt: m.createdAt,
      events: m.events.map((e) => ({
        id: Number(e.id),
        type: e.type as ChatEventType,
        sequenceOrder: e.sequenceOrder,
        content: e.content,
        filePath: e.filePath,
        metadata: e.metadata,
      })),
    }));
  }

  async settleSaga(sagaId: string, to: ChatEventStatus): Promise<'updated' | 'already-handled' | 'unknown'> {
    // Conditional update = idempotent and safe under concurrent/duplicate Kafka deliveries.
    const { count } = await this.prisma.chatEvent.updateMany({
      where: { sagaId, status: ChatEventStatus.PENDING },
      data: { status: to },
    });
    if (count > 0) return 'updated';
    const exists = await this.prisma.chatEvent.findUnique({ where: { sagaId }, select: { id: true } });
    return exists ? 'already-handled' : 'unknown';
  }
}

export class PrismaUsageRepository implements UsageRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async addTokens(userId: number, date: string, tokens: number): Promise<void> {
    await this.prisma.usageLog.upsert({
      where: { userId_date: { userId: BigInt(userId), date: day(date) } },
      create: { userId: BigInt(userId), date: day(date), tokensUsed: tokens },
      update: { tokensUsed: { increment: tokens } },
    });
  }

  async getTokens(userId: number, date: string): Promise<number> {
    const row = await this.prisma.usageLog.findUnique({
      where: { userId_date: { userId: BigInt(userId), date: day(date) } },
      select: { tokensUsed: true },
    });
    return row?.tokensUsed ?? 0;
  }
}
