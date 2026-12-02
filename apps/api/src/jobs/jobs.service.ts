import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { type EnqueueOptions, JobQueue, type QueueKey } from '@wh/jobs';
import { APP_CONFIG } from '../config/config.module';
import { type AppConfig } from '../config/env';

/**
 * The API only enqueues work; the worker app processes it.
 * Business code will create a `job` row and enqueue in one transaction (from M1).
 */
@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Jobs');
  private readonly queue: JobQueue;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.queue = new JobQueue({
      connectionString: config.databaseUrl,
      schema: config.jobs.schema,
      onError: (error) => this.logger.error({ err: error }, 'Job queue error'),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.queue.start();
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.stop();
  }

  enqueue<T extends object>(
    queue: QueueKey,
    data: T,
    options?: EnqueueOptions,
  ): Promise<string | null> {
    return this.queue.enqueue(queue, data, options);
  }

  ping(): Promise<void> {
    return this.queue.ping();
  }
}
