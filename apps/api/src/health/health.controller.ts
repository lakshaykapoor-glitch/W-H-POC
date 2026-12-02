import { Controller, Get, HttpCode, Inject, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { type Health } from '@wh/contracts';
import { type StorageService } from '@wh/storage';
import { type FastifyReply } from 'fastify';
import { Public } from '../auth/decorators';
import { PrismaService } from '../database/prisma.service';
import { JobsService } from '../jobs/jobs.service';
import { STORAGE } from '../storage/storage.module';

/** Probes for the container platform. Not under /api/v1 and not authenticated. */
@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    @Inject(STORAGE) private readonly storage: StorageService,
  ) {}

  @Public()
  @Get('live')
  @HttpCode(200)
  live(): Health {
    return { status: 'ok' };
  }

  @Public()
  @Get('ready')
  async ready(@Res({ passthrough: true }) reply: FastifyReply): Promise<Health> {
    const probe = async (fn: () => Promise<void>) => {
      try {
        await fn();
        return 'ok' as const;
      } catch {
        return 'failing' as const;
      }
    };
    const checks = {
      database: await probe(() => this.prisma.ping()),
      jobQueue: await probe(() => this.jobs.ping()),
      storage: await probe(() => this.storage.ping()),
    };
    const healthy = Object.values(checks).every((check) => check === 'ok');
    void reply.status(healthy ? 200 : 503);
    return { status: healthy ? 'ok' : 'degraded', checks };
  }
}
