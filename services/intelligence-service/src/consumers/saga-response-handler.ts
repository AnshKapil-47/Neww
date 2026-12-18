import { ChatEventStatus, type FileStoreResponseEvent } from '@lovable/common';
import type { ChatRepository } from '../repositories/types.js';

/** Port of IntelligenceSagaResponseHandler (topic file-store-responses, group intelligence-group). */
export class SagaResponseHandler {
  constructor(
    private readonly repo: ChatRepository,
    private readonly log: { info: (o: object, m: string) => void; warn: (o: object, m: string) => void; debug: (o: object, m: string) => void },
  ) {}

  async handle(response: FileStoreResponseEvent): Promise<void> {
    const to = response.success ? ChatEventStatus.CONFIRMED : ChatEventStatus.FAILED;
    const outcome = await this.repo.settleSaga(response.sagaId, to);
    if (outcome === 'unknown') {
      this.log.debug({ sagaId: response.sagaId }, 'saga response for an unknown saga, ignoring');
    } else if (outcome === 'already-handled') {
      this.log.info({ sagaId: response.sagaId }, 'response for saga already handled, skipping');
    } else if (response.success) {
      this.log.info({ sagaId: response.sagaId }, 'saga CONFIRMED');
    } else {
      // Java only logged "Deleting event" and never changed the row (bug): the event stayed PENDING forever.
      this.log.warn({ sagaId: response.sagaId, error: response.errorMessage }, 'saga FAILED');
    }
  }
}
