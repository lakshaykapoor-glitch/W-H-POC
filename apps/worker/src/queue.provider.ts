import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { JobQueue } from '@wh/jobs';
import { WORKER_CONFIG, type WorkerConfig } from './config';

/** Owns the pg-boss connection for this worker process. */
@Injectable()
export class QueueProvider implements OnModuleDestroy {
  private readonly logger = new Logger('Queue');
  readonly queue: JobQueue;

  constructor(@Inject(WORKER_CONFIG) config: WorkerConfig) {
    this.queue = new JobQueue({
      connectionString: config.databaseUrl,
      schema: config.jobsSchema,
      onError: (error) => this.logger.error({ err: error }, 'Job queue error'),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.stop();
  }
}
