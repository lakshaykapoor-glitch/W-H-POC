import PgBoss from 'pg-boss';
import { QUEUES, type QueueDefinition, type QueueKey } from './queues';

export interface JobQueueOptions {
  connectionString: string;
  /** Postgres schema for pg-boss tables (kept separate from application tables). */
  schema?: string;
  onError?: (error: Error) => void;
}

export interface EnqueueOptions {
  /** Deduplicates jobs with the same key while one is queued or active. */
  singletonKey?: string;
  startAfterSeconds?: number;
}

export type JobHandler<T> = (data: T, meta: { id: string; queue: string }) => Promise<void>;

/**
 * Thin wrapper around pg-boss so the rest of the code never depends on its API directly.
 * The queue lives in PostgreSQL, so a job can be created in the same database as the record
 * it processes (ARCHITECTURE AD-09).
 */
export class JobQueue {
  private readonly boss: PgBoss;
  private started = false;
  private starting: Promise<void> | undefined;

  constructor(options: JobQueueOptions) {
    this.boss = new PgBoss({
      connectionString: options.connectionString,
      schema: options.schema ?? 'pgboss',
    });
    this.boss.on('error', (error: Error) => options.onError?.(error));
  }

  /** Starts pg-boss (creates its schema on first run) and registers all known queues. */
  start(): Promise<void> {
    // Several processors call start() during bootstrap; they all share one start-up.
    this.starting ??= this.doStart().catch((error: unknown) => {
      this.starting = undefined;
      throw error;
    });
    return this.starting;
  }

  private async doStart(): Promise<void> {
    await this.boss.start();
    for (const queue of Object.values(QUEUES) as QueueDefinition[]) {
      await this.boss.createQueue(queue.name, {
        name: queue.name,
        expireInSeconds: queue.expireInSeconds,
        retryLimit: queue.retryLimit,
        retryBackoff: queue.retryBackoff,
      });
    }
    this.started = true;
  }

  async stop(): Promise<void> {
    if (!this.started) return;
    await this.boss.stop({ graceful: true, timeout: 10_000 });
    this.started = false;
    this.starting = undefined;
  }

  async enqueue<T extends object>(
    queue: QueueKey,
    data: T,
    options: EnqueueOptions = {},
  ): Promise<string | null> {
    const definition = QUEUES[queue];
    return this.boss.send(definition.name, data, {
      singletonKey: options.singletonKey,
      startAfter: options.startAfterSeconds,
    });
  }

  /** Registers a handler. One job at a time per worker by default (batchSize 1). */
  async work<T extends object>(queue: QueueKey, handler: JobHandler<T>): Promise<void> {
    const definition = QUEUES[queue];
    await this.boss.work<T>(definition.name, { batchSize: 1 }, async (jobs) => {
      for (const job of jobs) {
        await handler(job.data, { id: job.id, queue: definition.name });
      }
    });
  }

  /** For /health/ready: confirms the queue tables are reachable. */
  async ping(): Promise<void> {
    await this.boss.getQueueSize(QUEUES.systemHeartbeat.name);
  }
}
