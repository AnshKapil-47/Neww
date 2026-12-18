import {
  KafkaTopics,
  type EventPublisher,
  type FileStoreRequestEvent,
  type FileStoreResponseEvent,
} from '@lovable/common';
import type { FileRepository } from '../repositories/types.js';
import type { FileService } from '../services/file-service.js';

type Logger = { info(o: unknown, m?: string): void; error(o: unknown, m?: string): void };

/**
 * Port of FileStorageConsumer (saga participant).
 *  1. already processed (idempotency)  -> re-send success
 *  2. Object-storage put + [project_files upsert, processed_events insert] in one DB transaction
 *  3. publish FileStoreResponseEvent (only after the DB commit)
 * Business failures become `success=false` responses; infrastructure failures while publishing
 * throw, so Kafka redelivers and the idempotency check makes the retry safe.
 */
export class FileStorageConsumer {
  constructor(
    private readonly files: FileService,
    private readonly repo: Pick<FileRepository, 'isProcessed'>,
    private readonly publisher: EventPublisher,
    private readonly log: Logger,
  ) {}

  async handle(req: FileStoreRequestEvent): Promise<void> {
    if (await this.repo.isProcessed(req.sagaId)) {
      this.log.info({ sagaId: req.sagaId }, 'duplicate saga detected, resending previous ACK');
      return this.respond(req, true, null);
    }
    try {
      this.log.info({ projectId: req.projectId, path: req.filePath }, 'saving file');
      await this.files.storeFile(req.projectId, req.filePath, req.content, req.sagaId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.log.error({ err, sagaId: req.sagaId }, 'error saving file');
      return this.respond(req, false, message);
    }
    await this.respond(req, true, null);
  }

  private respond(req: FileStoreRequestEvent, success: boolean, errorMessage: string | null): Promise<void> {
    const response: FileStoreResponseEvent = {
      sagaId: req.sagaId,
      success,
      errorMessage,
      projectId: req.projectId,
    };
    // Java sent this record without a key.
    return this.publisher.publish(KafkaTopics.FILE_STORE_RESPONSES, null, response);
  }
}
