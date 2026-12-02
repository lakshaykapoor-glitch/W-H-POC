import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@wh/db';
import { WORKER_CONFIG, type WorkerConfig } from '../config';

/** The worker's single Prisma client. */
@Injectable()
export class Database extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(WORKER_CONFIG) config: WorkerConfig) {
    super({ datasourceUrl: config.databaseUrl, log: ['warn', 'error'] });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
