import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ForbiddenError, UnauthorizedError, UpstreamError, callContext, currentUser, requireAuth } from '@lovable/common';
import type { WorkspaceApi } from '../clients/workspace-client.js';
import type { AiGenerationService } from '../services/generation-service.js';
import type { ChatService } from '../services/chat-service.js';

export interface IntelligenceDeps {
  generation: Pick<AiGenerationService, 'start'>;
  chats: ChatService;
  workspace: Pick<WorkspaceApi, 'checkPermission'>;
}

// Java `ChatRequest(String message, Long projectId)`. Added validation: blank messages are rejected (400)
// instead of being sent to the model.
const ChatRequestSchema = z.object({
  message: z.string().refine((s) => s.trim().length > 0, 'must not be blank'),
  projectId: z.number().int().positive(),
});
const ChatEventResponseSchema = z.object({
  id: z.number(),
  type: z.string(),
  sequenceOrder: z.number(),
  content: z.string().nullable(),
  filePath: z.string().nullable(),
  metadata: z.string().nullable(),
});
const ChatResponseSchema = z.object({
  id: z.number(),
  role: z.string(),
  events: z.array(ChatEventResponseSchema),
  content: z.string().nullable(),
  tokensUsed: z.number().nullable(),
  createdAt: z.string(),
});

/** One Spring `ServerSentEvent<StreamResponse>` frame: `data:` + Jackson JSON, no space, blank line. */
export const sseFrame = (text: string): string => `data:${JSON.stringify({ text })}\n\n`;

export function intelligenceRoutes(deps: IntelligenceDeps): FastifyPluginAsync {
  return async (instance) => {
    const app = instance.withTypeProvider<ZodTypeProvider>();
    app.addHook('preHandler', requireAuth);

    /** `@PreAuthorize("@security.canEditProject(#projectId)")`: workspace-service decides, we forward the JWT. */
    async function canEditProject(projectId: number, ctx: ReturnType<typeof callContext>): Promise<boolean> {
      try {
        return await deps.workspace.checkPermission(projectId, 'EDIT', ctx);
      } catch (err) {
        if (err instanceof UpstreamError && err.upstreamStatus === 401) {
          throw new UnauthorizedError('Jwt token is expired or invalid');
        }
        app.log.error({ err, projectId }, 'workspace-service failed during permission check');
        return false;
      }
    }

    app.post(
      '/chat/stream',
      { schema: { body: ChatRequestSchema } },
      async (req, reply) => {
        const user = currentUser(req);
        const { message, projectId } = req.body;
        const ctx = callContext(req);

        if (!(await canEditProject(projectId, ctx))) throw new ForbiddenError();
        // Everything that can still fail with a normal JSON error happens before the stream is opened.
        const generation = await deps.generation.start({ userMessage: message, projectId, userId: user.userId, ctx });

        // ---- SSE (replaces Flux<ServerSentEvent<StreamResponse>>) ----
        reply.hijack();
        const raw = reply.raw;
        raw.writeHead(200, {
          ...reply.getHeaders(),
          'content-type': 'text/event-stream;charset=UTF-8',
          'cache-control': 'no-cache',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
          'x-request-id': req.id,
        } as Record<string, string>);
        raw.flushHeaders();

        const abort = new AbortController();
        const onClose = () => abort.abort();
        raw.on('close', onClose); // client went away: stop paying for tokens

        try {
          const result = await generation.run((text) => {
            if (!raw.writableEnded && !raw.destroyed) raw.write(sseFrame(text));
          }, abort.signal);
          raw.end();
          // Java: finalize runs after the stream completed, on another thread; failures are only logged.
          await generation.finalize(result).catch((err) => req.log.error({ err }, 'finalizeChats failed'));
        } catch (err) {
          if (abort.signal.aborted) {
            req.log.info({ projectId }, 'client disconnected, generation cancelled (nothing is saved)');
          } else {
            req.log.error({ err, projectId }, 'error during streaming');
            // Spring just broke the connection; we tell the client in the stream's own shape, then close.
            if (!raw.writableEnded && !raw.destroyed) raw.write(sseFrame('Error: the AI request failed. Please try again.'));
            raw.end();
          }
        } finally {
          raw.off('close', onClose);
        }
      },
    );

    app.get(
      '/chat/projects/:projectId',
      { schema: { params: z.object({ projectId: z.coerce.number().int() }), response: { 200: z.array(ChatResponseSchema) } } },
      (req) => deps.chats.getProjectChatHistory(req.params.projectId, currentUser(req).userId),
    );
  };
}
