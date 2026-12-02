import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { DocEngineClient } from '../clients/doc-engine.client';
import { QueueProvider } from '../queue.provider';

interface HeartbeatJob {
  sentAt: string;
}

/**
 * Infrastructure check only (no business logic): proves that jobs flow API/worker → queue →
 * worker and that the worker can reach the document engine. Business processors (ingest,
 * ai.mapping, deck.compose, …) are added per milestone in this folder.
 */
@Injectable()
export class HeartbeatProcessor implements OnApplicationBootstrap {
  private readonly logger = new Logger('Heartbeat');

  constructor(
    private readonly queueProvider: QueueProvider,
    private readonly docEngine: DocEngineClient,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const { queue } = this.queueProvider;
    await queue.start();
    await queue.work<HeartbeatJob>('systemHeartbeat', async (data, meta) => {
      let docEngine = 'unreachable';
      try {
        const health = await this.docEngine.health();
        docEngine = `${health.status} (${health.version})`;
      } catch {
        // Reported below; the heartbeat itself must not fail because of a downstream service.
      }
      this.logger.log({ jobId: meta.id, sentAt: data.sentAt, docEngine }, 'Heartbeat processed');
    });
    await queue.enqueue('systemHeartbeat', { sentAt: new Date().toISOString() });
    this.logger.log('Worker ready: listening for jobs');
  }
}
